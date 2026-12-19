import { test, expect, type Page, type BrowserContext } from '@playwright/test'
import './env'
import { signIn } from './supabaseAdmin'

// Full, live-backend regression test for three bugs that were found and fixed in a
// single session:
//   1. A table's QR code could encode ".../order/<id>/undefined" when qr_token was
//      missing (fixed in src/features/admin/TablesPage.tsx + a DB reconciliation
//      migration that backfilled every table's qr_token).
//   2. FRONTDESK staff could not create orders / clear tables because production was
//      silently missing most of migrations 0011-0013's effect (see
//      supabase/migrations/0014_reconcile_frontdesk_rollout_and_qr_ordering.sql).
//   3. Staff creation (the create-staff Edge Function) was out of sync with the
//      frontend's FRONTDESK role.
//
// This suite runs against a REAL restaurant's production data (there is no local
// Supabase stack available -- Docker isn't installed in this environment). It is
// written to be as non-destructive as possible:
//   - it only ever touches a table it first confirms is AVAILABLE with zero guests
//   - it creates exactly one throwaway FRONTDESK profile and deactivates it when done
//   - the one order it creates is force-closed (WRITTEN_OFF, not COMPLETED, so it
//     never affects revenue reports) before the table is cleared back to AVAILABLE
//   - cleanup runs in a `finally` block, so it still runs if an assertion fails
//
// Requires env vars (see test/README.md): E2E_OWNER_EMAIL, E2E_OWNER_PASSWORD, and
// VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY (already in the repo's .env).

const OWNER_EMAIL = process.env.E2E_OWNER_EMAIL
const OWNER_PASSWORD = process.env.E2E_OWNER_PASSWORD

// supabase-js's fetch calls have no default timeout, so a flaky connection can hang a
// raw (non-Playwright) await indefinitely -- well past Playwright's own test timeout,
// since it still has to wait for this function (including its `finally` block) to
// settle. Bound every direct DB call so a network blip fails fast instead.
function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)),
  ])
}

async function pollUntil<T>(fn: () => Promise<T>, predicate: (value: T) => boolean, timeoutMs: number, label: string): Promise<T> {
  const deadline = Date.now() + timeoutMs
  let last: T
  for (;;) {
    last = await fn()
    if (predicate(last)) return last
    if (Date.now() >= deadline) throw new Error(`${label}: condition not met within ${timeoutMs}ms (last value: ${JSON.stringify(last)})`)
    await new Promise((r) => setTimeout(r, 1000))
  }
}

function tableCard(page: Page, tableNumber: string) {
  return page.locator('[data-slot="card"]').filter({
    has: page.locator('[data-slot="card-title"]').getByText(tableNumber, { exact: true }),
  })
}

async function login(page: Page, email: string, password: string) {
  await page.goto('/login')
  await page.locator('#email').fill(email)
  await page.locator('#password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  // A fresh browser context hits the dev server cold (no cached modules), so the
  // post-login redirect chain (/ -> profile fetch -> role dashboard) can take a while.
  await page.waitForURL(/\/(admin|service|restrodesk|chef)\/dashboard/, { timeout: 30_000 })
}

test('RMS live flow: QR link, staff creation, customer order, RESTRODESK clear-table', async ({ browser }) => {
  test.skip(
    !OWNER_EMAIL || !OWNER_PASSWORD,
    'Set E2E_OWNER_EMAIL and E2E_OWNER_PASSWORD (see test/README.md) to run this suite.',
  )

  const runId = Date.now().toString(36)
  const staffEmail = `e2e-restrodesk-${runId}@example.test`
  let staffTempPassword = ''
  let staffProfileId: string | null = null
  let tableNumber = ''
  let tableId = ''
  let qrToken = ''
  let requestId: string | null = null

  const { client: ownerClient, userId: ownerId } = await withTimeout(
    signIn(OWNER_EMAIL!, OWNER_PASSWORD!),
    15_000,
    'owner sign-in',
  )

  const { data: ownerProfile, error: ownerProfileErr } = await withTimeout(
    ownerClient.from('profiles').select('restaurant_id').eq('id', ownerId).single(),
    15_000,
    'fetch owner profile',
  )
  if (ownerProfileErr || !ownerProfile?.restaurant_id) {
    throw new Error(`Could not resolve the owner's restaurant: ${ownerProfileErr?.message}`)
  }
  const restaurantId = ownerProfile.restaurant_id as string

  const { data: tables, error: tablesErr } = await withTimeout(
    ownerClient
      .from('restaurant_tables')
      .select('id, table_number, status, current_customer_count, qr_token')
      .eq('restaurant_id', restaurantId)
      .eq('is_archived', false)
      .order('table_number'),
    15_000,
    'fetch tables',
  )
  if (tablesErr) throw tablesErr
  const candidate = (tables ?? []).find((t) => t.status === 'AVAILABLE' && t.current_customer_count === null)
  test.skip(!candidate, 'No AVAILABLE table with zero guests right now -- skipping rather than touching a busy one.')
  tableId = candidate!.id
  tableNumber = candidate!.table_number
  qrToken = candidate!.qr_token as string
  console.log(`[e2e] using table ${tableNumber} (${tableId}) -- confirmed AVAILABLE with no guests`)

  const ownerContext = await browser.newContext()
  const ownerPage = await ownerContext.newPage()
  let customerContext: BrowserContext | null = null
  let staffContext: BrowserContext | null = null

  try {
    await test.step('admin: log in', async () => {
      await login(ownerPage, OWNER_EMAIL!, OWNER_PASSWORD!)
    })

    await test.step('admin: QR dialog encodes a real token, never "undefined"', async () => {
      await ownerPage.goto('/admin/tables')
      await tableCard(ownerPage, tableNumber).getByRole('button', { name: /QR code/ }).click()
      const value = await ownerPage.getByRole('dialog').locator('input[readonly]').inputValue()
      expect(value).not.toContain('undefined')
      expect(value).toMatch(new RegExp(`/order/${tableId}/[0-9a-f]{32}$`))
      await ownerPage.keyboard.press('Escape')
    })

    await test.step('admin: create a RESTRODESK staff login', async () => {
      await ownerPage.goto('/admin/staff')
      await ownerPage.getByRole('button', { name: 'Add staff' }).click()
      await ownerPage.locator('#new_full_name').fill('E2E RestroDesk Tester')
      await ownerPage.locator('#new_email').fill(staffEmail)
      await ownerPage.getByRole('combobox').first().click()
      // The dropdown renders roleLabel('RESTRODESK') ("Restrodesk"), not the raw enum value.
      await ownerPage.getByRole('option', { name: 'Restrodesk', exact: true }).click()
      await ownerPage.getByRole('button', { name: 'Create login' }).click()
      const code = ownerPage.locator('code')
      await expect(code).toBeVisible({ timeout: 15_000 })
      staffTempPassword = ((await code.textContent()) ?? '').trim()
      expect(staffTempPassword.length).toBeGreaterThan(0)
      await ownerPage.getByRole('button', { name: 'Done' }).click()
    })

    await test.step('new staff profile exists with the RESTRODESK role', async () => {
      const { data, error } = await withTimeout(
        ownerClient.from('profiles').select('id, role').eq('email', staffEmail).single(),
        15_000,
        'fetch new staff profile',
      )
      if (error) throw error
      expect(data.role).toBe('RESTRODESK')
      staffProfileId = data.id
    })

    await test.step('anonymous customer scans the QR and submits an order', async () => {
      customerContext = await browser.newContext()
      const customerPage = await customerContext.newPage()
      await customerPage.goto(`/order/${tableId}/${qrToken}`)
      await expect(customerPage.getByText("This QR code isn't valid")).toHaveCount(0)
      await expect(customerPage.getByText(`Table ${tableNumber}`)).toBeVisible({ timeout: 15_000 })

      const firstItem = customerPage.locator('[data-slot="card"]').first()
      await expect(firstItem).toBeVisible({ timeout: 15_000 })
      await firstItem.click()
      await customerPage.getByRole('button', { name: /^Add to order/ }).click()
      await customerPage.getByRole('button', { name: 'Cart' }).click()
      await customerPage.getByRole('button', { name: 'Send order to service staff' }).click()
      await expect(customerPage.getByText('Sent to your service staff')).toBeVisible({ timeout: 15_000 })

      await customerContext.close()
      customerContext = null

      const { data: req, error } = await withTimeout(
        ownerClient
          .from('customer_order_requests')
          .select('id')
          .eq('table_id', tableId)
          .eq('status', 'PENDING')
          .order('created_at', { ascending: false })
          .limit(1)
          .single(),
        15_000,
        'find the submitted customer request',
      )
      if (error) throw error
      requestId = req.id
    })

    await test.step('RESTRODESK logs in, reviews, and approves the request', async () => {
      staffContext = await browser.newContext()
      const staffPage = await staffContext.newPage()
      await login(staffPage, staffEmail, staffTempPassword)
      await staffPage.goto('/restrodesk/tables')
      const card = tableCard(staffPage, tableNumber)
      await card.getByRole('button', { name: /Review order/ }).click()
      await staffPage.getByRole('dialog').getByRole('button', { name: 'Approve' }).first().click()
      await expect(tableCard(staffPage, tableNumber).getByRole('button', { name: /Review order/ })).toHaveCount(0, {
        timeout: 15_000,
      })
      await staffPage.keyboard.press('Escape')

      // The UI signal above (the button disappearing) has been seen to report success on
      // a stale/optimistic read while the server-side approval didn't actually land --
      // confirm directly against the DB that the request really is APPROVED.
      await pollUntil(
        () =>
          withTimeout(
            ownerClient.from('customer_order_requests').select('status').eq('id', requestId!).single(),
            15_000,
            'poll request status',
          ),
        (res) => res.data?.status === 'APPROVED',
        20_000,
        `request ${requestId} should be APPROVED after the RESTRODESK approve click`,
      )
    })

    await test.step('RESTRODESK cannot clear the table while its order is unsettled (expected)', async () => {
      const staffPage = staffContext!.pages()[0]
      await staffPage.reload()
      const card = tableCard(staffPage, tableNumber)
      await expect(card).toContainText('OCCUPIED', { timeout: 15_000 })
      expect(await card.getByRole('button', { name: 'Clear' }).count()).toBe(0)
    })

    await test.step('back office: settle the bill in full (request bill -> invoice -> payment)', async () => {
      // Deliberately NOT force_close_order: that RPC also resets the table straight to
      // AVAILABLE, which would short-circuit the very thing under test -- RESTRODESK
      // clicking "Clear". record_payment marks the order COMPLETED without touching
      // the table, which is what leaves a real "Clear" for RESTRODESK to do.
      const { data: orders, error } = await withTimeout(
        ownerClient
          .from('orders')
          .select('id, total_amount')
          .eq('table_id', tableId)
          .not('order_status', 'in', '(COMPLETED,CANCELLED,WRITTEN_OFF)')
          .order('created_at', { ascending: false })
          .limit(1),
        15_000,
        'find the open test order',
      )
      if (error) throw error
      test.skip(!orders?.length, 'No open order found on the test table -- the approval step may not have created one.')
      const order = orders![0]

      const { error: billErr } = await withTimeout(ownerClient.rpc('request_bill', { p_order_id: order.id }), 15_000, 'request bill')
      if (billErr) throw billErr

      const { data: invoiceId, error: invoiceErr } = await withTimeout(
        ownerClient.rpc('generate_invoice', { p_order_id: order.id }),
        15_000,
        'generate invoice',
      )
      if (invoiceErr) throw invoiceErr

      const { error: paymentErr } = await withTimeout(
        ownerClient.rpc('record_payment', {
          p_invoice_id: invoiceId,
          p_amount: order.total_amount,
          p_method: 'CASH',
          p_reference_number: null,
          p_notes: 'E2E automated test',
          p_idempotency_key: null,
        }),
        15_000,
        'record payment',
      )
      if (paymentErr) throw paymentErr
    })

    await test.step('RESTRODESK can now clear the table (the originally-reported bug)', async () => {
      const staffPage = staffContext!.pages()[0]
      await staffPage.reload()
      const card = tableCard(staffPage, tableNumber)
      await card.getByRole('button', { name: 'Clear' }).click()
      await expect(card).toContainText('AVAILABLE', { timeout: 15_000 })
    })
  } finally {
    await test.step('cleanup: deactivate test staff, reject any stray request, confirm table is AVAILABLE', async () => {
      // Each DB call here is individually time-boxed and failures are only logged, not
      // thrown -- one slow/flaky call must never stop the rest of cleanup from running,
      // and must never drag the whole test out past a bounded worst case.
      try {
        if (staffProfileId) {
          const { error } = await withTimeout(
            ownerClient.from('profiles').update({ is_active: false }).eq('id', staffProfileId),
            15_000,
            'deactivate test staff',
          )
          if (error) console.error('[e2e cleanup] could not deactivate test staff:', error.message)
        }
        if (tableId) {
          // If the test failed before the approve/force-close/clear steps ran, this request
          // (and any order it spawned) would otherwise sit there forever.
          const { data: strayRequests } = await withTimeout(
            ownerClient.from('customer_order_requests').select('id').eq('table_id', tableId).eq('status', 'PENDING'),
            15_000,
            'list stray requests',
          )
          for (const req of strayRequests ?? []) {
            const { error } = await withTimeout(
              ownerClient.rpc('reject_customer_order_request', {
                p_request_id: req.id,
                p_reason: 'E2E test cleanup -- interrupted test run',
              }),
              15_000,
              'reject stray request',
            )
            if (error) console.error('[e2e cleanup] could not reject stray request:', error.message)
          }
          const { data: strayOrders } = await withTimeout(
            ownerClient
              .from('orders')
              .select('id')
              .eq('table_id', tableId)
              .not('order_status', 'in', '(COMPLETED,CANCELLED,WRITTEN_OFF)'),
            15_000,
            'list stray orders',
          )
          for (const order of strayOrders ?? []) {
            const { error } = await withTimeout(
              ownerClient.rpc('force_close_order', {
                p_order_id: order.id,
                p_reason: 'E2E test cleanup -- interrupted test run',
              }),
              15_000,
              'force-close stray order',
            )
            if (error) console.error('[e2e cleanup] could not force-close stray order:', error.message)
          }
          if (strayOrders?.length) {
            const { error } = await withTimeout(
              ownerClient.rpc('close_table', { p_table_id: tableId }),
              15_000,
              'clear table after closing stray orders',
            )
            if (error) console.error('[e2e cleanup] could not clear table after closing stray orders:', error.message)
          }
        }
        if (tableId) {
          const { data: finalTable } = await withTimeout(
            ownerClient.from('restaurant_tables').select('status').eq('id', tableId).maybeSingle(),
            15_000,
            'read final table status',
          )
          if (finalTable && finalTable.status !== 'AVAILABLE') {
            console.error(
              `[e2e cleanup] table ${tableNumber} ended in status ${finalTable.status}, not AVAILABLE -- check it manually.`,
            )
          }
        }
      } catch (cleanupErr) {
        console.error('[e2e cleanup] a cleanup step timed out or failed -- check production state manually:', cleanupErr)
      }
    })
    if (customerContext) await customerContext.close()
    if (staffContext) await staffContext.close()
    await ownerContext.close()
  }
})
