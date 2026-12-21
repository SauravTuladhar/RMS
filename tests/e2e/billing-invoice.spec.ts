import { test, expect, type Page } from '@playwright/test'
import './env'
import { signIn } from './supabaseAdmin'

// Live, real-backend end-to-end test for the ADMIN billing/invoicing flow: generate an
// invoice off a served order, record a payment against it, and confirm the order drops
// out of the "To invoice" list the moment it's invoiced (regardless of payment status).
// There's no local Supabase stack available in this environment (no Docker), so this
// runs directly against the real "Momo Palace" production project, same constraint as
// tests/e2e/full-flow.spec.ts.
//
// generate_invoice/record_payment both require RESTRODESK/OWNER/ADMIN (is_active_staff),
// and ToInvoiceTab/InvoicesTab are mounted at both /admin/billing (RoleLayout
// roles=['ADMIN']) and /restrodesk/billing (roles=['RESTRODESK']) -- see src/App.tsx.
// This test drives it as ADMIN/OWNER via /admin/billing, the same account every other
// spec in this suite already logs in as, so there's no throwaway staff login to create
// or clean up.
//
// IMPORTANT -- why this test records a PARTIAL payment, not a full one:
// record_payment (supabase/migrations/0034_customer_visit_linking.sql, the latest of
// several redefinitions across 0009/0015/0023/0034) sets the order to COMPLETED the
// moment the invoice is fully paid, and that is enforced as a one-way door: the
// `prevent_terminal_status_change` trigger (supabase/migrations/0008_rls_policies.sql)
// raises on ANY update to orders.order_status once it is COMPLETED or CANCELLED, for
// every role, including a direct table UPDATE as ADMIN -- there is no RPC or policy
// that can move a COMPLETED order back to WRITTEN_OFF afterwards. force_close_order
// itself explicitly rejects a COMPLETED order ("Order is already COMPLETED"). So a test
// that fully pays its invoice would permanently leave one real COMPLETED order in
// production revenue reports forever, not just for the duration of the run -- the
// single thing this suite must never do. Paying less than the full total keeps
// record_payment's auto-complete branch from ever firing: the invoice goes UNPAID ->
// PARTIALLY_PAID and the order stays in its original billable status (SERVED here),
// so cleanup can still force_close_order it to WRITTEN_OFF like every other spec does.
// This still exercises the real payment-recording path end to end (RPC, UI, payment
// history, invoice payment_status) -- it just never crosses the one irreversible line.
//
// Safety / non-destructiveness, mirroring the conventions in tests/e2e/full-flow.spec.ts:
//   - It only ever picks a table that is currently AVAILABLE with zero guests, and the
//     cheapest currently-available (non-archived) menu item -- both looked up at
//     runtime, never hardcoded -- and skips with a clear reason if neither exists.
//   - It creates exactly one throwaway order (customer_name "E2E Billing Test
//     <timestamp>", quantity 1 of the cheapest item) to keep its footprint on real
//     inventory/revenue as small as possible, and the order's single item is served
//     without ever letting the order fully pay/complete.
//   - Cleanup runs in a `finally` block and, in order: deletes any `payments` row it
//     created (payments.invoice_id -> invoices has `on delete restrict`, so payments
//     must go first), deletes any `invoice_items`/`invoices` rows it created (both
//     `invoices` and `invoice_items` carry their own `FOR ALL` RLS policy scoped to
//     is_active_staff(['RESTRODESK','OWNER','ADMIN']) -- see
//     supabase/migrations/0023_rename_waiter_and_frontdesk_roles.sql -- so the signed-in
//     ADMIN session can delete them directly), then force-closes the order (still
//     non-terminal, so this always succeeds) to WRITTEN_OFF and clears the table back to
//     AVAILABLE, regardless of how far the test got.
//
// If the suite is interrupted (e.g. the process is killed) before cleanup runs, check
// for and manually fix:
//   - An order with customer_name like "E2E Billing Test *" left OPEN/SERVED/etc; write
//     it off (never leave or complete it).
//   - A stray `invoices` row (and its `invoice_items`/`payments` rows) for that order --
//     delete the `payments` row(s) first, then the `invoice_items`/`invoices` rows.
//   - The test table stuck as OCCUPIED/BILL_REQUESTED -- clear it from the UI.
//
// Requires env vars (see tests/e2e/README.md): E2E_OWNER_EMAIL, E2E_OWNER_PASSWORD (an
// ADMIN/OWNER account), and VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY (already in the
// repo's .env).

const OWNER_EMAIL = process.env.E2E_OWNER_EMAIL
const OWNER_PASSWORD = process.env.E2E_OWNER_PASSWORD

// supabase-js's fetch calls have no default timeout, so a flaky connection can hang a
// raw (non-Playwright) await indefinitely -- well past Playwright's own test timeout.
// Bound every direct DB call so a network blip fails fast instead.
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

async function login(page: Page, email: string, password: string) {
  await page.goto('/login')
  await page.locator('#email').fill(email)
  await page.locator('#password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL(/\/admin\/dashboard/, { timeout: 30_000 })
}

function orderCard(page: Page, orderNumber: string) {
  return page.locator('[data-slot="card"]').filter({
    has: page.locator('[data-slot="card-title"]').getByText(`Order ${orderNumber}`, { exact: true }),
  })
}

// Matches InvoicesTab.tsx's row markup exactly (it has no other hook to select by).
function invoiceRow(page: Page, invoiceNumber: string) {
  return page.locator('.flex.items-center.justify-between.gap-4.px-4.py-3').filter({ hasText: invoiceNumber })
}

test('ADMIN billing: generate invoice, record a payment, to-invoice list clears', async ({ browser }) => {
  test.skip(
    !OWNER_EMAIL || !OWNER_PASSWORD,
    'Set E2E_OWNER_EMAIL and E2E_OWNER_PASSWORD (see tests/e2e/README.md) to run this suite.',
  )

  const runId = Date.now().toString(36)
  const customerName = `E2E Billing Test ${runId}`
  let tableId = ''
  let tableNumber = ''
  let orderId: string | null = null
  let orderNumber = ''
  let invoiceId = ''

  const { client: ownerClient, userId: ownerId } = await withTimeout(
    signIn(OWNER_EMAIL!, OWNER_PASSWORD!),
    15_000,
    'owner sign-in',
  )

  const { data: ownerProfile, error: ownerProfileErr } = await withTimeout(
    ownerClient.from('profiles').select('restaurant_id, role').eq('id', ownerId).single(),
    15_000,
    'fetch owner profile',
  )
  if (ownerProfileErr || !ownerProfile?.restaurant_id) {
    throw new Error(`Could not resolve the owner's restaurant: ${ownerProfileErr?.message}`)
  }
  test.skip(ownerProfile.role !== 'ADMIN' && ownerProfile.role !== 'OWNER', 'E2E_OWNER_EMAIL must be an ADMIN (or legacy OWNER) account.')
  const restaurantId = ownerProfile.restaurant_id as string

  const { data: tables, error: tablesErr } = await withTimeout(
    ownerClient
      .from('restaurant_tables')
      .select('id, table_number, status, current_customer_count')
      .eq('restaurant_id', restaurantId)
      .eq('is_archived', false)
      .order('table_number'),
    15_000,
    'fetch tables',
  )
  if (tablesErr) throw tablesErr
  const candidateTable = (tables ?? []).find((t) => t.status === 'AVAILABLE' && t.current_customer_count === null)
  test.skip(!candidateTable, 'No AVAILABLE table with zero guests right now -- skipping rather than touching a busy one.')
  tableId = candidateTable!.id
  tableNumber = candidateTable!.table_number
  console.log(`[e2e] using table ${tableNumber} (${tableId}) -- confirmed AVAILABLE with no guests`)

  // Pick the cheapest currently-orderable item so the real order this test creates (and
  // its resulting invoice/payment/inventory deduction) has the smallest possible footprint.
  const { data: menuItems, error: menuErr } = await withTimeout(
    ownerClient
      .from('menu_items')
      .select('id, name, base_price')
      .eq('restaurant_id', restaurantId)
      .eq('is_available', true)
      .eq('is_archived', false)
      .order('base_price', { ascending: true })
      .limit(1),
    15_000,
    'fetch cheapest menu item',
  )
  if (menuErr) throw menuErr
  test.skip(!menuItems?.length, 'No available menu item found for this restaurant -- skipping.')
  const menuItem = menuItems![0]
  console.log(`[e2e] using menu item "${menuItem.name}" (${menuItem.id}, NPR ${menuItem.base_price})`)

  const context = await browser.newContext()
  const page = await context.newPage()

  try {
    let orderSubtotal = 0
    let orderTaxAmount = 0
    let orderServiceCharge = 0
    let orderDiscountAmount = 0
    let orderTotal = 0

    await test.step('seed a billable order directly via RPC (one unit of the cheapest item, marked served)', async () => {
      const { data: newOrderId, error: createErr } = await withTimeout(
        ownerClient.rpc('create_order_with_items', {
          p_table_id: tableId,
          p_customer_name: customerName,
          p_customer_count: 1,
          p_order_type: 'DINE_IN',
          p_items: [{ menu_item_id: menuItem.id, variant_id: null, quantity: 1, addon_ids: [], special_instructions: null }],
          p_notes: 'E2E automated test (billing-invoice.spec.ts)',
          p_idempotency_key: crypto.randomUUID(),
        }),
        15_000,
        'create test order',
      )
      if (createErr) throw createErr
      orderId = newOrderId as string

      const { data: order, error: orderFetchErr } = await withTimeout(
        ownerClient
          .from('orders')
          .select('order_number, subtotal, tax_amount, service_charge, discount_amount, total_amount')
          .eq('id', orderId)
          .single(),
        15_000,
        'fetch created order',
      )
      if (orderFetchErr) throw orderFetchErr
      orderNumber = order.order_number
      orderSubtotal = order.subtotal
      orderTaxAmount = order.tax_amount
      orderServiceCharge = order.service_charge
      orderDiscountAmount = order.discount_amount
      orderTotal = order.total_amount
      console.log(`[e2e] created order ${orderNumber} (${orderId}), total NPR ${orderTotal}`)

      const { data: orderItems, error: itemsErr } = await withTimeout(
        ownerClient.from('order_items').select('id').eq('order_id', orderId),
        15_000,
        'fetch order items',
      )
      if (itemsErr) throw itemsErr

      // ADMIN/OWNER is allowed any item-status transition (see update_order_item_status in
      // supabase/migrations/0009_rpc_functions.sql), so this jumps straight to SERVED
      // without needing to drive the kitchen through ACCEPTED -> PREPARING -> READY first.
      for (const item of orderItems ?? []) {
        const { error } = await withTimeout(
          ownerClient.rpc('update_order_item_status', { p_order_item_id: item.id, p_new_status: 'SERVED' }),
          15_000,
          'mark order item served',
        )
        if (error) throw error
      }

      await pollUntil(
        () =>
          withTimeout(
            ownerClient.from('orders').select('order_status').eq('id', orderId!).single(),
            15_000,
            'poll order status',
          ),
        (res) => res.data?.order_status === 'SERVED',
        15_000,
        `order ${orderId} should be SERVED after marking its item served`,
      )
    })

    // Deliberately a PARTIAL payment later, not "Full" -- see the file-level comment on
    // why a fully-paid invoice (which record_payment auto-completes the order for) can
    // never be safely undone, and must never be left behind even temporarily. Checked
    // now, right after the order exists, so a too-cheap item skips before generating a
    // real invoice for nothing.
    const partialAmount = Math.round((orderTotal / 2) * 100) / 100
    test.skip(
      partialAmount <= 0 || partialAmount >= orderTotal,
      `Order total NPR ${orderTotal} is too small to split into a partial payment -- skipping.`,
    )

    await test.step('admin: log in and open Billing -> To invoice', async () => {
      await login(page, OWNER_EMAIL!, OWNER_PASSWORD!)
      await page.goto('/admin/billing')
      await expect(page.getByRole('tab', { name: 'To invoice' })).toBeVisible({ timeout: 15_000 })
    })

    await test.step('the seeded order appears in "To invoice"', async () => {
      const card = orderCard(page, orderNumber)
      await expect(card).toBeVisible({ timeout: 15_000 })
      await expect(card).toContainText(customerName)
    })

    let invoiceNumber = ''

    await test.step('generate an invoice for it, and confirm its total is the order\'s item total + tax', async () => {
      await orderCard(page, orderNumber).getByRole('button', { name: 'Generate invoice' }).click()
      await expect(page.getByText('Invoice generated')).toBeVisible({ timeout: 15_000 })

      const { data: invoice, error } = await pollUntil(
        () =>
          withTimeout(
            ownerClient
              .from('invoices')
              .select('id, invoice_number, subtotal, tax_amount, service_charge_amount, discount_amount, total_amount')
              .eq('order_id', orderId!)
              .maybeSingle(),
            15_000,
            'poll for generated invoice',
          ),
        (res) => !!res.data,
        15_000,
        `invoice for order ${orderId} should exist after clicking Generate invoice`,
      )
      if (error) throw error
      invoiceId = invoice!.id
      invoiceNumber = invoice!.invoice_number
      console.log(`[e2e] generated invoice ${invoiceNumber} (${invoiceId}), total NPR ${invoice!.total_amount}`)

      // generate_invoice snapshots the order's own billing fields onto the invoice --
      // confirm that snapshot is exact, and that the total really is subtotal (the item
      // total) plus tax (less discount, plus service charge, matching how both the order
      // and the invoice compute their own total_amount).
      expect(invoice!.subtotal).toBeCloseTo(orderSubtotal, 2)
      expect(invoice!.tax_amount).toBeCloseTo(orderTaxAmount, 2)
      expect(invoice!.service_charge_amount).toBeCloseTo(orderServiceCharge, 2)
      expect(invoice!.discount_amount).toBeCloseTo(orderDiscountAmount, 2)
      expect(invoice!.total_amount).toBeCloseTo(orderTotal, 2)
      expect(invoice!.total_amount).toBeCloseTo(
        invoice!.subtotal - invoice!.discount_amount + invoice!.service_charge_amount + invoice!.tax_amount,
        2,
      )
    })

    await test.step('"To invoice" clears for this order as soon as it has an invoice', async () => {
      await expect(orderCard(page, orderNumber)).toHaveCount(0, { timeout: 15_000 })
    })

    await test.step('open the new invoice from the Invoices tab', async () => {
      await page.getByRole('tab', { name: 'Invoices' }).click()
      const row = invoiceRow(page, invoiceNumber)
      await expect(row).toBeVisible({ timeout: 15_000 })
      await expect(row).toContainText('UNPAID')
      await row.getByRole('button', { name: 'View' }).click()
      await expect(page.getByRole('dialog').getByText(`Invoice ${invoiceNumber}`)).toBeVisible({ timeout: 15_000 })
    })

    await test.step('record a partial payment against the invoice', async () => {
      const dialog = page.getByRole('dialog')
      const remainingLabel = dialog.getByText(/^Record payment — remaining/)
      await expect(remainingLabel).toBeVisible({ timeout: 15_000 })
      const remainingBeforeText = (await remainingLabel.textContent()) ?? ''
      await dialog.getByPlaceholder('Amount').fill(partialAmount.toFixed(2))
      await dialog.getByRole('button', { name: 'Record payment' }).click()
      await expect(page.getByText('Payment recorded')).toBeVisible({ timeout: 15_000 })
      // Partially paid: the invoice shows PARTIALLY PAID (not PAID), and the "record a
      // payment" section is still here with a smaller remaining balance -- proof the
      // order was never fully settled and record_payment's auto-complete branch never fired.
      await expect(dialog.getByText('PARTIALLY PAID', { exact: true })).toBeVisible({ timeout: 15_000 })
      const remainingLabelAfter = dialog.getByText(/^Record payment — remaining/)
      await expect(remainingLabelAfter).toBeVisible({ timeout: 15_000 })
      await expect(remainingLabelAfter).not.toHaveText(remainingBeforeText)

      await pollUntil(
        () =>
          withTimeout(
            ownerClient.from('invoices').select('payment_status').eq('id', invoiceId).single(),
            15_000,
            'poll invoice payment status',
          ),
        (res) => res.data?.payment_status === 'PARTIALLY_PAID',
        15_000,
        `invoice ${invoiceId} should be PARTIALLY_PAID after a partial payment`,
      )

      // The order must stay in its original billable status -- never COMPLETED -- so
      // cleanup can still force_close_order it below.
      const { data: orderAfter, error: orderAfterErr } = await withTimeout(
        ownerClient.from('orders').select('order_status').eq('id', orderId!).single(),
        15_000,
        'read order status after partial payment',
      )
      if (orderAfterErr) throw orderAfterErr
      expect(orderAfter.order_status).toBe('SERVED')
    })

    await test.step('the payment appears in the invoice\'s payment history with the right amount', async () => {
      const dialog = page.getByRole('dialog')
      const { data: payments, error } = await withTimeout(
        ownerClient.from('payments').select('id, amount, method').eq('invoice_id', invoiceId),
        15_000,
        'fetch payments for invoice',
      )
      if (error) throw error
      expect(payments ?? []).toHaveLength(1)
      expect(payments![0].amount).toBeCloseTo(partialAmount, 2)
      expect(payments![0].method).toBe('CASH')

      // The payment-history row renders as "{amount} · {method} · {date}" -- match that
      // combination (not a bare "CASH" text, which would also match the still-visible
      // payment-method <Select>'s own trigger and be ambiguous).
      const amountText = partialAmount.toFixed(2)
      await expect(dialog.getByText(new RegExp(`${amountText.replace('.', '\\.')}.*·.*CASH`))).toBeVisible({ timeout: 15_000 })
    })

    await test.step('"To invoice" still has nothing for this order after the payment', async () => {
      await page.keyboard.press('Escape')
      await page.getByRole('tab', { name: 'To invoice' }).click()
      await expect(orderCard(page, orderNumber)).toHaveCount(0, { timeout: 15_000 })
    })
  } finally {
    await test.step('cleanup: delete the test payment/invoice, force-close the test order, clear the table', async () => {
      // Each DB call here is individually time-boxed and failures are only logged, not
      // thrown -- one slow/flaky call must never stop the rest of cleanup from running.
      try {
        if (invoiceId) {
          // payments.invoice_id -> invoices is `on delete restrict`, so payments must be
          // deleted before the invoice. invoice_items cascades from invoices, but it's
          // deleted explicitly too rather than relying solely on the cascade.
          const { error: paymentsErr } = await withTimeout(
            ownerClient.from('payments').delete().eq('invoice_id', invoiceId),
            15_000,
            'delete test payment(s)',
          )
          if (paymentsErr) console.error('[e2e cleanup] could not delete test payment(s):', paymentsErr.message)

          const { error: itemsErr } = await withTimeout(
            ownerClient.from('invoice_items').delete().eq('invoice_id', invoiceId),
            15_000,
            'delete test invoice_items',
          )
          if (itemsErr) console.error('[e2e cleanup] could not delete test invoice_items:', itemsErr.message)

          const { error: invoiceErr } = await withTimeout(
            ownerClient.from('invoices').delete().eq('id', invoiceId),
            15_000,
            'delete test invoice',
          )
          if (invoiceErr) console.error('[e2e cleanup] could not delete test invoice:', invoiceErr.message)
        }

        if (tableId) {
          // force_close_order rejects an order that is already COMPLETED/CANCELLED/
          // WRITTEN_OFF, so this only ever touches a still-open stray order -- by design,
          // this test's order should never reach COMPLETED in the first place (see the
          // file-level comment), but this also covers a run that failed before the
          // partial-payment step ran at all.
          const { data: strayOrders } = await withTimeout(
            ownerClient
              .from('orders')
              .select('id, order_status')
              .eq('table_id', tableId)
              .not('order_status', 'in', '(COMPLETED,CANCELLED,WRITTEN_OFF)'),
            15_000,
            'list stray orders',
          )
          for (const order of strayOrders ?? []) {
            const { error } = await withTimeout(
              ownerClient.rpc('force_close_order', {
                p_order_id: order.id,
                p_reason: 'E2E test cleanup -- billing-invoice.spec.ts',
              }),
              15_000,
              'force-close stray order',
            )
            if (error) console.error('[e2e cleanup] could not force-close stray order:', error.message)
          }

          // Catch the case force_close_order itself refuses: an order that somehow did
          // reach COMPLETED. It cannot be un-completed (see the file-level comment), but
          // this makes that fact loud rather than silent, since it is the one outcome
          // this whole test is designed to avoid.
          const { data: completedStray } = await withTimeout(
            ownerClient.from('orders').select('id').eq('table_id', tableId).eq('order_status', 'COMPLETED').eq('customer_name', customerName),
            15_000,
            'check for a completed test order',
          )
          if (completedStray?.length) {
            console.error(
              `[e2e cleanup] order(s) ${completedStray.map((o) => o.id).join(', ')} for "${customerName}" ended COMPLETED and cannot be reverted (orders_prevent_terminal_status_change) -- this should never happen; check production revenue reports manually.`,
            )
          }

          const { data: tableNow } = await withTimeout(
            ownerClient.from('restaurant_tables').select('status').eq('id', tableId).maybeSingle(),
            15_000,
            'read table status before close_table',
          )
          if (tableNow && tableNow.status !== 'AVAILABLE') {
            const { error: closeErr } = await withTimeout(
              ownerClient.rpc('close_table', { p_table_id: tableId }),
              15_000,
              'clear table',
            )
            if (closeErr) console.error('[e2e cleanup] could not clear table:', closeErr.message)
          }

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
    await context.close()
  }
})
