import { addDays, format } from 'date-fns'
import { test, expect, type Page } from '@playwright/test'
import './env'
import { newAnonClient, signIn } from './supabaseAdmin'

// Live, real-backend end-to-end test for the public hotel booking flow
// (the unauthenticated /book page, src/features/public/PublicBookingPage.tsx, backed
// by the anon RPCs in supabase/migrations/0022_hotel_rooms_and_bookings.sql, as
// re-defined by 0038_module_toggle_enforcement.sql).
//
// This runs against the real production project (no local Supabase stack / Docker in
// this environment, same constraint as every other spec in this suite -- see
// tests/e2e/README.md). It is written to be as non-destructive as possible:
//   - it never touches an existing room or booking; it only ever reads the current
//     list of active rooms and probes for a date range that's genuinely free right
//     now (via the same check_room_availability RPC the real page calls), looked up
//     at runtime rather than hardcoded
//   - the one booking it creates uses an obviously-synthetic guest name/phone/email
//     and books ~200+ days out, deliberately far outside any real guest's itinerary
//   - that booking row is DELETED outright (not just cancelled) from `room_bookings`
//     in a `finally` block, via the signed-in ADMIN/OWNER's client -- the
//     `room_bookings_all` RLS policy (migration 0022) is `for all to authenticated`
//     gated only on `is_active_staff(restaurant_id, [HOTELDESK, OWNER, ADMIN])`, i.e.
//     it covers delete, not just update/cancel, so nothing needs to stay behind as a
//     CANCELLED row. Cleanup runs even if an assertion fails partway through.
//   - create_room_booking's upsert_customer_visit call (migration 0033) also leaves a
//     `customers` row keyed on (restaurant_id, guest_phone) -- cleaned up in the same
//     `finally` block via the owner client (the `customers_write` RLS policy,
//     migration 0033, covers ADMIN too).
//   - create_room_booking also inserts `notifications` rows (recipient_role broadcast
//     to HOTELDESK/OWNER/ADMIN) for staff to see the new booking. These are NOT
//     cleaned up: migration 0008's RLS only grants `notifications_select` and
//     `notifications_update_mark_read` (the latter requires `recipient_id = auth.uid()`,
//     but these rows carry `recipient_role`, not `recipient_id`) -- there is no delete
//     policy at all, by design ("Creation happens via RPCs/triggers ... not direct
//     client inserts"). So a couple of harmless, non-financial NEW_BOOKING
//     notification rows are left behind for this synthetic booking; this is the one
//     piece of residue this spec cannot clean up itself.
//
// If the suite is interrupted before cleanup runs, check for and manually remove:
// a `room_bookings` row (and matching `customers` row) with `guest_email` like
// `e2e-booking-*@example.test` / `guest_phone` like `+e2e-*`.
//
// Requires env vars (see tests/e2e/README.md): E2E_OWNER_EMAIL, E2E_OWNER_PASSWORD
// (an ADMIN/OWNER account on the restaurant whose rooms the public site serves), and
// VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY (already in the repo's .env).

const OWNER_EMAIL = process.env.E2E_OWNER_EMAIL
const OWNER_PASSWORD = process.env.E2E_OWNER_PASSWORD

type CandidateRoom = {
  id: string
  name: string
  nightly_rate: number
  max_guests: number
}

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

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Mirrors src/lib/currency.ts's formatNPR -- duplicated rather than imported so this
// spec doesn't reach across the `@/` path alias into app source (no other spec in this
// suite does; Playwright's ts config here isn't guaranteed to resolve it).
function formatNPR(amount: number): string {
  return `NPR ${new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount)}`
}

// Probes check_room_availability (the exact RPC the real /book page debounces on) for
// each active room, starting ~200 days out so a real guest's itinerary is never in
// range, and walking forward a few weeks if that first date is already booked. Never
// assumes a room/date is free -- only returns one it has just confirmed is.
async function findBookableSlot(
  rooms: CandidateRoom[],
  anonClient: ReturnType<typeof newAnonClient>,
): Promise<{ room: CandidateRoom; checkIn: string; checkOut: string } | null> {
  for (const room of rooms) {
    for (let offset = 200; offset < 200 + 21; offset++) {
      const checkInIso = format(addDays(new Date(), offset), 'yyyy-MM-dd')
      const checkOutIso = format(addDays(new Date(), offset + 1), 'yyyy-MM-dd')
      const { data, error } = await withTimeout(
        anonClient.rpc('check_room_availability', { p_room_id: room.id, p_check_in: checkInIso, p_check_out: checkOutIso }),
        15_000,
        `check availability for room ${room.id}`,
      )
      if (error) {
        console.error(`[e2e] check_room_availability failed for room ${room.id}:`, error.message)
        continue
      }
      if (data === true) return { room, checkIn: checkInIso, checkOut: checkOutIso }
    }
  }
  return null
}

function card(page: Page, titleText: string) {
  return page.locator('[data-slot="card"]').filter({
    has: page.locator('[data-slot="card-title"]').getByText(titleText),
  })
}

// The confirmation panel and the lookup-result card both render labelled numeric/text
// fields as `<p>Label</p><p>Value</p>` siblings with no stable test id -- this is the
// same "find the label, read its following sibling" trick the original spec used for
// `Nights`, generalized so the new subtotal/tax/total assertions can reuse it.
function valueAfterLabel(page: Page, label: string) {
  return page.getByText(label, { exact: true }).locator('xpath=following-sibling::*').first()
}

async function selectRoomAndDates(page: Page, room: CandidateRoom, checkIn: string, checkOut: string) {
  await page.locator('#room').click()
  await page.getByRole('option', { name: new RegExp(`^${escapeRegExp(room.name)}`) }).click()
  await page.locator('#check_in').fill(checkIn)
  await page.locator('#check_out').fill(checkOut)
}

test('public /book page: browse rooms, submit a booking, look it up, then confirm it in the DB', async ({ browser }) => {
  test.skip(
    !OWNER_EMAIL || !OWNER_PASSWORD,
    'Set E2E_OWNER_EMAIL and E2E_OWNER_PASSWORD (see tests/e2e/README.md) to run this suite.',
  )

  const runId = Date.now().toString(36)
  const guestName = 'E2E Playwright Tester'
  // Obviously-synthetic throwaway contact details (never a real guest's), matching the
  // `e2e-<timestamp>@example.test` / `+e2e-<timestamp>` conventions used elsewhere in
  // this suite.
  const guestPhone = `+e2e-${runId}-${String(Date.now()).slice(-6)}`
  const guestEmail = `e2e-booking-${runId}@example.test`

  let bookingId: string | null = null
  let bookingReference: string | null = null

  const { client: ownerClient, userId: ownerId } = await withTimeout(signIn(OWNER_EMAIL!, OWNER_PASSWORD!), 15_000, 'owner sign-in')

  const { data: ownerProfile, error: ownerProfileErr } = await withTimeout(
    ownerClient.from('profiles').select('restaurant_id').eq('id', ownerId).single(),
    15_000,
    'fetch owner profile',
  )
  if (ownerProfileErr || !ownerProfile?.restaurant_id) {
    throw new Error(`Could not resolve the owner's restaurant: ${ownerProfileErr?.message}`)
  }
  const restaurantId = ownerProfile.restaurant_id as string

  const { data: settings, error: settingsErr } = await withTimeout(
    ownerClient.from('restaurant_settings').select('hotel_module_enabled, tax_percent').eq('restaurant_id', restaurantId).single(),
    15_000,
    'fetch restaurant_settings',
  )
  if (settingsErr) throw settingsErr
  test.skip(settings?.hotel_module_enabled !== true, 'hotel_module_enabled is off for this tenant -- the /book page would refuse bookings.')
  const taxPercent = Number(settings?.tax_percent ?? 0)

  const anonClient = newAnonClient()
  const { data: publicHotel, error: publicHotelErr } = await withTimeout(
    anonClient.rpc('get_public_hotel_info'),
    15_000,
    'fetch public hotel info',
  )
  if (publicHotelErr) throw publicHotelErr
  const publicInfo = publicHotel as unknown as { restaurant_id: string }
  test.skip(
    publicInfo.restaurant_id !== restaurantId,
    "The public /book page currently serves a different restaurant than E2E_OWNER_EMAIL's -- skipping rather than guessing.",
  )

  const { data: rooms, error: roomsErr } = await withTimeout(
    ownerClient
      .from('rooms')
      .select('id, name, nightly_rate, max_guests')
      .eq('restaurant_id', restaurantId)
      .eq('is_active', true)
      .order('sort_order'),
    15_000,
    'fetch active rooms',
  )
  if (roomsErr) throw roomsErr
  test.skip(!rooms?.length, 'No active rooms configured for this tenant -- the /book page has nothing to show.')

  const slot = await findBookableSlot(rooms as CandidateRoom[], anonClient)
  test.skip(!slot, 'Could not find a free room + date combination right now -- skipping rather than touching a conflicting booking.')
  const { room: candidateRoom, checkIn, checkOut } = slot!
  console.log(`[e2e] using room "${candidateRoom.name}" (${candidateRoom.id}) for ${checkIn} -> ${checkOut}, confirmed free`)

  // Expected totals, computed the same way create_room_booking does (1 night, since
  // checkOut is checkIn + 1 day): subtotal = nightly_rate, tax = round(subtotal *
  // tax_percent / 100, 2), total = subtotal + tax.
  const expectedNights = 1
  const expectedSubtotal = candidateRoom.nightly_rate * expectedNights
  const expectedTaxAmount = Math.round(((expectedSubtotal * taxPercent) / 100) * 100) / 100
  const expectedTotal = expectedSubtotal + expectedTaxAmount

  const context = await browser.newContext()
  const page = await context.newPage()

  try {
    await test.step('anonymous visitor opens /book and sees the reservation form', async () => {
      await page.goto('/book')
      await expect(card(page, 'Reservation details')).toBeVisible({ timeout: 15_000 })
    })

    await test.step('selects the room, dates, and confirms availability', async () => {
      await selectRoomAndDates(page, candidateRoom, checkIn, checkOut)
      await expect(page.getByText('Available for these dates')).toBeVisible({ timeout: 15_000 })
    })

    await test.step('fills guest details (not yet submitting)', async () => {
      await page.locator('#guest_name').fill(guestName)
      await page.locator('#guest_phone').fill(guestPhone)
      await page.locator('#guest_email').fill(guestEmail)
    })

    await test.step('entering more guests than the room allows is blocked client-side, no RPC round-trip', async () => {
      const overCapacity = String(candidateRoom.max_guests + 1)
      await page.locator('#num_guests').fill(overCapacity)
      await expect(page.getByText(new RegExp(`Enter a number between 1 and ${candidateRoom.max_guests}`))).toBeVisible()
      await expect(page.getByRole('button', { name: 'Confirm booking' })).toBeDisabled()
      // Reset to a valid guest count before continuing with the real submission below.
      await page.locator('#num_guests').fill('1')
      await expect(page.getByRole('button', { name: 'Confirm booking' })).toBeEnabled()
    })

    await test.step('submits the booking', async () => {
      await page.getByRole('button', { name: 'Confirm booking' }).click()
      await expect(page.getByRole('heading', { name: 'Booking confirmed' })).toBeVisible({ timeout: 15_000 })
    })

    await test.step('confirmation panel shows a real booking reference and correct nights/subtotal/tax/total math', async () => {
      bookingReference = ((await page.locator('code').textContent()) ?? '').trim()
      expect(bookingReference.length).toBeGreaterThan(0)
      await expect(valueAfterLabel(page, 'Nights')).toHaveText(String(expectedNights))
      await expect(valueAfterLabel(page, 'Subtotal')).toHaveText(formatNPR(expectedSubtotal))
      await expect(valueAfterLabel(page, 'Tax')).toHaveText(formatNPR(expectedTaxAmount))
      await expect(valueAfterLabel(page, 'Total')).toHaveText(formatNPR(expectedTotal))
    })

    await test.step('the booking lookup card finds this booking by reference + phone', async () => {
      await page.locator('#lookup_reference').fill(bookingReference!)
      await page.locator('#lookup_phone').fill(guestPhone)
      await page.getByRole('button', { name: 'Look up' }).click()
      await expect(page.getByText(candidateRoom.name, { exact: true })).toBeVisible({ timeout: 15_000 })
      await expect(page.getByText('PENDING', { exact: true })).toBeVisible()
      await expect(page.getByText('Payment: UNPAID')).toBeVisible()
    })

    await test.step('the booking really landed in the DB as PENDING/UNPAID for the right room + dates + amounts', async () => {
      const { data: row, error } = await withTimeout(
        ownerClient
          .from('room_bookings')
          .select('id, room_id, status, payment_status, guest_phone, guest_email, check_in, check_out, nights, subtotal, tax_amount, total_amount')
          .eq('booking_reference', bookingReference!)
          .single(),
        15_000,
        'fetch the created booking',
      )
      if (error) throw error
      bookingId = row.id as string
      expect(row.room_id).toBe(candidateRoom.id)
      expect(row.status).toBe('PENDING')
      expect(row.payment_status).toBe('UNPAID')
      expect(row.guest_phone).toBe(guestPhone)
      expect(row.guest_email).toBe(guestEmail)
      expect(row.check_in).toBe(checkIn)
      expect(row.check_out).toBe(checkOut)
      expect(row.nights).toBe(expectedNights)
      expect(Number(row.subtotal)).toBeCloseTo(expectedSubtotal, 2)
      expect(Number(row.tax_amount)).toBeCloseTo(expectedTaxAmount, 2)
      expect(Number(row.total_amount)).toBeCloseTo(expectedTotal, 2)
    })

    await test.step('a second visitor trying to book the exact same room + dates sees it marked unavailable', async () => {
      const context2 = await browser.newContext()
      const page2 = await context2.newPage()
      try {
        await page2.goto('/book')
        await expect(card(page2, 'Reservation details')).toBeVisible({ timeout: 15_000 })
        await selectRoomAndDates(page2, candidateRoom, checkIn, checkOut)
        await expect(page2.getByText('Not available for these dates, try different dates')).toBeVisible({ timeout: 15_000 })
        await page2.locator('#guest_name').fill('E2E Second Visitor')
        await page2.locator('#guest_phone').fill(`+e2e-${runId}-dup`)
        await expect(page2.getByRole('button', { name: 'Confirm booking' })).toBeDisabled()
      } finally {
        await context2.close()
      }
    })
  } finally {
    await test.step('cleanup: delete the test booking (and its customer record) so nothing real is left behind', async () => {
      // Individually time-boxed and failures are only logged, not thrown -- cleanup must
      // run to completion (and in bounded time) even if an earlier step failed.
      try {
        if (!bookingId && bookingReference) {
          const { data: fallback } = await withTimeout(
            ownerClient.from('room_bookings').select('id').eq('booking_reference', bookingReference).maybeSingle(),
            15_000,
            'fallback lookup of booking by reference',
          )
          bookingId = (fallback?.id as string | undefined) ?? null
        }
        if (!bookingId) {
          // Last resort: the UI may have failed before it ever showed us a reference --
          // find our own synthetic booking by its unmistakable throwaway phone number.
          const { data: stray } = await withTimeout(
            ownerClient
              .from('room_bookings')
              .select('id')
              .eq('guest_phone', guestPhone)
              .in('status', ['PENDING', 'CONFIRMED'])
              .maybeSingle(),
            15_000,
            'fallback lookup of booking by guest phone',
          )
          bookingId = (stray?.id as string | undefined) ?? null
        }

        if (bookingId) {
          const { error: deleteErr } = await withTimeout(
            ownerClient.from('room_bookings').delete().eq('id', bookingId),
            15_000,
            'delete test booking',
          )
          if (deleteErr) {
            console.error(`[e2e cleanup] could not delete booking ${bookingId}:`, deleteErr.message)
          } else {
            const { data: stillThere } = await withTimeout(
              ownerClient.from('room_bookings').select('id').eq('id', bookingId).maybeSingle(),
              15_000,
              'verify booking deletion',
            )
            if (stillThere) {
              console.error(`[e2e cleanup] booking ${bookingId} still exists after delete -- check it manually.`)
            }
          }
        } else {
          console.error(
            `[e2e cleanup] never resolved a booking id for guest_phone ${guestPhone} -- if the booking was created, delete it manually.`,
          )
        }

        // create_room_booking's upsert_customer_visit (migration 0033) also leaves a
        // `customers` row for this synthetic phone -- remove it too so no stray
        // customer profile lingers in production.
        const { error: customerDeleteErr } = await withTimeout(
          ownerClient.from('customers').delete().eq('restaurant_id', restaurantId).eq('phone', guestPhone),
          15_000,
          'delete test customer record',
        )
        if (customerDeleteErr) {
          console.error('[e2e cleanup] could not delete test customer record:', customerDeleteErr.message)
        }

        // NOT cleaned up: the NEW_BOOKING notification rows create_room_booking inserted
        // for HOTELDESK/OWNER/ADMIN. Migration 0008's RLS grants `notifications_select`
        // and a `notifications_update_mark_read` policy scoped to `recipient_id =
        // auth.uid()` -- but these rows carry `recipient_role`, not `recipient_id`, and
        // there is no delete policy at all (by design: "Creation happens via
        // RPCs/triggers ... not direct client inserts"). So a couple of harmless,
        // non-financial notification rows for this synthetic booking are left behind;
        // this is a known, documented gap, not an oversight.
      } catch (cleanupErr) {
        console.error('[e2e cleanup] a cleanup step timed out or failed -- check production state manually:', cleanupErr)
      }
    })
    await context.close()
  }
})
