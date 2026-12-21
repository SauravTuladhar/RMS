import { test, expect, type Page } from '@playwright/test'
import './env'
import { signIn } from './supabaseAdmin'

// Live, real-backend end-to-end test for the per-restaurant hotel/restaurant module
// toggle feature (restaurant_settings.hotel_module_enabled / restaurant_module_enabled,
// migration 0037, see docs/DATABASE_SCHEMA.md). As ADMIN:
//   1. open Settings and confirm the Hotel nav items start visible
//   2. turn hotel_module_enabled off and save
//   3. confirm "Hotel Rooms"/"Hotel Bookings" disappear from the ADMIN nav
//   4. confirm a direct visit to /admin/hotel/rooms shows ModuleDisabledNotice
//      instead of the page content
//   5. turn hotel_module_enabled back on and confirm the nav + page are restored
//
// This test MUTATES a live production settings row (the real "Momo Palace" tenant --
// there's no local Supabase stack / Docker in this environment, same constraint as
// tests/e2e/full-flow.spec.ts). To keep it safe to re-run and safe to interrupt:
//   - It reads the row's current hotel_module_enabled value FIRST and restores that
//     exact value in a `finally` block, so a failed assertion mid-test still leaves
//     the tenant the way it found it.
//   - It skips itself (rather than guessing) if hotel_module_enabled isn't already
//     `true` when the test starts -- that's the documented default for every tenant,
//     and the only starting state this test's assertions make sense against.
//   - It never reads, writes, or asserts on restaurant_module_enabled, or any other
//     settings field -- only hotel_module_enabled.
//
// Requires env vars (see tests/e2e/README.md): E2E_OWNER_EMAIL, E2E_OWNER_PASSWORD
// (an ADMIN/OWNER account), and VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY (already
// in the repo's .env).
//
// Do NOT run this against production without an explicit human go-ahead -- it
// temporarily changes a live tenant's nav for real staff while it runs.

const ADMIN_EMAIL = process.env.E2E_OWNER_EMAIL
const ADMIN_PASSWORD = process.env.E2E_OWNER_PASSWORD

// supabase-js's fetch calls have no default timeout, so a flaky connection can hang a
// raw (non-Playwright) await indefinitely -- bound every direct DB call so a network
// blip fails fast instead of hanging the test (and its `finally` cleanup) forever.
function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)),
  ])
}

async function login(page: Page, email: string, password: string) {
  await page.goto('/login')
  await page.locator('#email').fill(email)
  await page.locator('#password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL(/\/admin\/dashboard/, { timeout: 30_000 })
}

// Scope to the desktop sidebar (`aside nav`) so this never also matches the mobile
// bottom-nav/"More" dialog copy of the same label -- at Playwright's default desktop
// viewport the sidebar is the only one actually rendered as visible markup anyway,
// but scoping keeps the locator unambiguous if that ever changes.
function navLink(page: Page, label: string) {
  return page.locator('aside nav').getByRole('link', { name: label, exact: true })
}

function modulesCard(page: Page) {
  return page.locator('[data-slot="card"]').filter({
    has: page.locator('[data-slot="card-title"]').getByText('Modules', { exact: true }),
  })
}

function hotelModuleSwitch(page: Page) {
  return modulesCard(page)
    .getByText('Hotel features', { exact: true })
    .locator('xpath=following-sibling::*[@role="switch"]')
}

test.describe('ADMIN: per-restaurant hotel module toggle', () => {
  test('turning hotel_module_enabled off hides the Hotel nav + pages, and back on restores them', async ({ browser }) => {
    test.skip(
      !ADMIN_EMAIL || !ADMIN_PASSWORD,
      'Set E2E_OWNER_EMAIL and E2E_OWNER_PASSWORD (see tests/e2e/README.md) to run this suite.',
    )

    const { client: adminClient, userId: adminId } = await withTimeout(
      signIn(ADMIN_EMAIL!, ADMIN_PASSWORD!),
      15_000,
      'admin sign-in',
    )

    const { data: profile, error: profileErr } = await withTimeout(
      adminClient.from('profiles').select('restaurant_id, role').eq('id', adminId).single(),
      15_000,
      'fetch admin profile',
    )
    if (profileErr || !profile?.restaurant_id) {
      throw new Error(`Could not resolve the admin's restaurant: ${profileErr?.message}`)
    }
    test.skip(profile.role !== 'ADMIN' && profile.role !== 'OWNER', 'E2E_OWNER_EMAIL must be an ADMIN (or legacy OWNER) account.')
    const restaurantId = profile.restaurant_id as string

    const { data: settingsRow, error: settingsErr } = await withTimeout(
      adminClient
        .from('restaurant_settings')
        .select('id, hotel_module_enabled, restaurant_module_enabled')
        .eq('restaurant_id', restaurantId)
        .single(),
      15_000,
      'fetch restaurant_settings',
    )
    if (settingsErr || !settingsRow) {
      throw new Error(`Could not fetch restaurant_settings for restaurant ${restaurantId}: ${settingsErr?.message}`)
    }
    const settingsId = settingsRow.id as string
    const originalHotelEnabled = settingsRow.hotel_module_enabled as boolean
    const originalRestaurantEnabled = settingsRow.restaurant_module_enabled as boolean

    test.skip(
      originalHotelEnabled !== true,
      'hotel_module_enabled is not currently true for this tenant -- skipping rather than assuming a starting UI state to toggle against.',
    )

    const context = await browser.newContext()
    const page = await context.newPage()

    try {
      await test.step('admin: log in and open Settings', async () => {
        await login(page, ADMIN_EMAIL!, ADMIN_PASSWORD!)
        await page.goto('/admin/settings')
        await expect(modulesCard(page)).toBeVisible({ timeout: 15_000 })
      })

      await test.step('sanity check: Hotel nav items and the hotel switch both start enabled', async () => {
        await expect(navLink(page, 'Hotel Rooms')).toBeVisible()
        await expect(navLink(page, 'Hotel Bookings')).toBeVisible()
        await expect(hotelModuleSwitch(page)).toHaveAttribute('aria-checked', 'true')
      })

      await test.step('turn the hotel module off and save', async () => {
        await hotelModuleSwitch(page).click()
        await expect(hotelModuleSwitch(page)).toHaveAttribute('aria-checked', 'false')
        await modulesCard(page).getByRole('button', { name: 'Save settings' }).click()
        await expect(page.getByText('Settings updated')).toBeVisible({ timeout: 15_000 })
      })

      await test.step('Hotel Rooms / Hotel Bookings disappear from the ADMIN nav', async () => {
        await expect(navLink(page, 'Hotel Rooms')).toHaveCount(0)
        await expect(navLink(page, 'Hotel Bookings')).toHaveCount(0)
      })

      await test.step('a direct visit to /admin/hotel/rooms shows the disabled notice, not the page', async () => {
        await page.goto('/admin/hotel/rooms')
        await expect(page.getByText('Hotel features are turned off')).toBeVisible({ timeout: 15_000 })
        await expect(page.getByRole('heading', { name: 'Rooms' })).toHaveCount(0)
      })

      await test.step('turn the hotel module back on and save', async () => {
        await page.goto('/admin/settings')
        await expect(hotelModuleSwitch(page)).toHaveAttribute('aria-checked', 'false', { timeout: 15_000 })
        await hotelModuleSwitch(page).click()
        await expect(hotelModuleSwitch(page)).toHaveAttribute('aria-checked', 'true')
        await modulesCard(page).getByRole('button', { name: 'Save settings' }).click()
        await expect(page.getByText('Settings updated')).toBeVisible({ timeout: 15_000 })
      })

      await test.step('Hotel Rooms / Hotel Bookings reappear in the ADMIN nav', async () => {
        await expect(navLink(page, 'Hotel Rooms')).toBeVisible()
        await expect(navLink(page, 'Hotel Bookings')).toBeVisible()
      })

      await test.step('/admin/hotel/rooms is reachable again', async () => {
        await page.goto('/admin/hotel/rooms')
        await expect(page.getByRole('heading', { name: 'Rooms' })).toBeVisible({ timeout: 15_000 })
        await expect(page.getByText('Hotel features are turned off')).toHaveCount(0)
      })
    } finally {
      await test.step('cleanup: restore hotel_module_enabled to its original value', async () => {
        // Individually time-boxed and failures are only logged, not thrown -- cleanup
        // must run to completion (and in bounded time) even if an earlier step failed.
        try {
          const { data: current, error: readErr } = await withTimeout(
            adminClient
              .from('restaurant_settings')
              .select('hotel_module_enabled, restaurant_module_enabled')
              .eq('id', settingsId)
              .maybeSingle(),
            15_000,
            'read current restaurant_settings before cleanup',
          )
          if (readErr) {
            console.error('[e2e cleanup] could not read current restaurant_settings:', readErr.message)
          } else if (current && current.hotel_module_enabled !== originalHotelEnabled) {
            const { error } = await withTimeout(
              adminClient
                .from('restaurant_settings')
                .update({ hotel_module_enabled: originalHotelEnabled })
                .eq('id', settingsId),
              15_000,
              'restore hotel_module_enabled',
            )
            if (error) console.error('[e2e cleanup] could not restore hotel_module_enabled:', error.message)
          }
          // restaurant_module_enabled is never written by this test -- only checked here
          // as a guard, in case something else in the app touched it unexpectedly.
          if (current && current.restaurant_module_enabled !== originalRestaurantEnabled) {
            console.error(
              `[e2e cleanup] restaurant_module_enabled changed from ${originalRestaurantEnabled} to ${current.restaurant_module_enabled} during this run -- this test never writes it; check production state manually.`,
            )
          }
        } catch (cleanupErr) {
          console.error(
            '[e2e cleanup] restoring hotel_module_enabled failed or timed out -- check production state manually:',
            cleanupErr,
          )
        }
      })
      await context.close()
    }
  })
})
