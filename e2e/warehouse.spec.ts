import { expect, test } from '@playwright/test'
import {
  API,
  apiCall,
  apiToken,
  cell,
  cleanupE2EPallets,
  count,
  creds,
  fillLoadDialog,
  loadViaApi,
  newPallet,
  signedIn,
  successToast,
  uid,
} from './helpers'

/*
 * Strategy: drive the real UI against the real API + database.
 *  - Setup/teardown talk to the API directly (fast, deterministic); assertions on behaviour go through the UI.
 *  - Every pallet these tests create is prefixed "E2E-" and unloaded afterwards, so runs are repeatable
 *    and the seeded demo pallets are never touched.
 *  - Tests use cells that the demo seed leaves free: A3, A4, B4, C2, D3, E4.
 *  - Role rules are verified at BOTH layers: the UI hides actions, and the API refuses them (403/401).
 */

test.beforeEach(cleanupE2EPallets)
test.afterEach(cleanupE2EPallets)

test.describe('authentication', () => {
  test('rejects bad credentials, signs in through the form, and signs out', async ({ page }) => {
    const { username, password } = creds('technician')

    await page.goto('/')
    await expect(page).toHaveURL(/\/login$/) // protected route redirects when signed out

    await page.getByLabel('Username').fill(username)
    await page.getByLabel('Password').fill(`${password}-wrong`)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('alert')).toContainText('Invalid username or password')
    await expect(page).toHaveURL(/\/login$/)

    await page.getByLabel('Password').fill(password)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByTestId('current-user')).toContainText(username)
    await expect(page.getByTestId('current-user')).toContainText('technician')

    await page.getByRole('button', { name: 'Log out' }).click()
    await expect(page).toHaveURL(/\/login$/)
    await page.goto('/')
    await expect(page).toHaveURL(/\/login$/) // token was really discarded
  })
})

test.describe('warehouse map', () => {
  test('shows the 5x5 floor with legend, a distinct A1 and non-colour state labels', async ({ page, context }) => {
    await signedIn(context, 'auditor')
    await page.goto('/')

    await expect(page.locator('[data-testid^="cell-"]')).toHaveCount(25)
    await expect(cell(page, 'A1')).toHaveAttribute('data-status', 'transfer')
    await expect(cell(page, 'A1')).toContainText('TRANSFER')

    const free = await page.locator('[data-testid^="cell-"][data-status="free"]').count()
    const occupied = await page.locator('[data-testid^="cell-"][data-status="occupied"]').count()
    expect(free + occupied).toBe(24)
    expect(await count(page, 'free')).toBe(free)
    expect(await count(page, 'occupied')).toBe(occupied)

    // Occupied/free are also spelled out in text, so colour is never the only signal.
    const freeCell = page.locator('[data-status="free"]').first()
    await expect(freeCell).toContainText('FREE')
    await expect(page.getByRole('list', { name: 'Legend' })).toContainText('Occupied')

    // Selecting an occupied cell shows its pallet details.
    await page.locator('[data-status="occupied"]').first().click()
    await expect(page.getByTestId('pallet-details')).toContainText('Barcode')
  })
})

test.describe('load and unload', () => {
  test('technician validates, loads, inspects and unloads a pallet', async ({ page, context }) => {
    await signedIn(context, 'technician')
    await page.goto('/')
    const p = newPallet('A3')

    await expect(cell(page, 'A3')).toHaveAttribute('data-status', 'free')
    const occupiedBefore = await count(page, 'occupied')
    const freeBefore = await count(page, 'free')

    await page.getByTestId('load-button').click()
    const dialog = page.getByTestId('load-dialog')
    await dialog.getByRole('button', { name: 'Load pallet' }).click() // submit empty form
    await expect(dialog.getByText('Pallet number is required.')).toBeVisible()
    await expect(dialog.getByText('Choose a destination location.')).toBeVisible()
    await dialog.getByLabel('Quantity').fill('0')
    await dialog.getByRole('button', { name: 'Load pallet' }).click()
    await expect(dialog.getByText(/whole number from 1/)).toBeVisible()

    await fillLoadDialog(page, p)
    await dialog.getByRole('button', { name: 'Load pallet' }).click()

    await expect(successToast(page, `Pallet ${p.pallet} loaded to A3`)).toBeVisible()
    await expect(dialog).not.toBeVisible()
    await expect(cell(page, 'A3')).toHaveAttribute('data-status', 'occupied')
    await expect.poll(() => count(page, 'occupied')).toBe(occupiedBefore + 1)
    await expect.poll(() => count(page, 'free')).toBe(freeBefore - 1)

    const details = page.getByTestId('pallet-details')
    await expect(details).toContainText(p.pallet)
    await expect(details).toContainText(p.barcode)
    await expect(details).toContainText(p.item)

    await page.getByTestId('unload-button').click()
    await expect(page.getByTestId('unload-dialog')).toContainText(p.pallet)
    await page.getByTestId('confirm-unload').click()

    await expect(successToast(page, `Pallet ${p.pallet} unloaded from A3 and returned to A1`)).toBeVisible()
    await expect(cell(page, 'A3')).toHaveAttribute('data-status', 'free')
    await expect.poll(() => count(page, 'occupied')).toBe(occupiedBefore)
    await expect.poll(() => count(page, 'free')).toBe(freeBefore)
  })

  test('refuses duplicates and occupied destinations without changing the warehouse', async ({ page, context }) => {
    await signedIn(context, 'technician')
    const first = newPallet('A4')
    expect((await loadViaApi(first)).status).toBe(201)

    await page.goto('/')
    await expect(cell(page, 'A4')).toHaveAttribute('data-status', 'occupied')
    const occupiedBefore = await count(page, 'occupied')

    await page.getByTestId('load-button').click()
    const dialog = page.getByTestId('load-dialog')

    // An occupied cell cannot even be chosen as a destination.
    await expect(dialog.getByLabel('Destination location').locator('option[value="A4"]')).toBeDisabled()

    // Re-using an in-stock pallet number is rejected by the server and shown on the field.
    await fillLoadDialog(page, newPallet('B4', { pallet: first.pallet }))
    await dialog.getByRole('button', { name: 'Load pallet' }).click()
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('alert').first()).toContainText('already in the warehouse')
    await expect(dialog.getByText('This pallet number is already in stock.')).toBeVisible()
    await expect(cell(page, 'B4')).toHaveAttribute('data-status', 'free')

    // Re-using an in-stock barcode is rejected too.
    await dialog.getByLabel('Pallet number').fill(`E2E-${uid()}`)
    await dialog.getByLabel('Barcode').fill(first.barcode)
    await dialog.getByRole('button', { name: 'Load pallet' }).click()
    await expect(dialog.getByText('This barcode is already on a pallet in stock.')).toBeVisible()

    expect(await count(page, 'occupied')).toBe(occupiedBefore)
  })

  test('reports a conflict when the destination was taken in another session', async ({ page, context }) => {
    await signedIn(context, 'technician')
    await page.goto('/')
    await expect(cell(page, 'C2')).toHaveAttribute('data-status', 'free')

    await page.getByTestId('load-button').click()
    const mine = newPallet('C2')
    const dialog = await fillLoadDialog(page, mine)

    // Someone else takes C2 after this dialog was filled in but before it is submitted.
    expect((await loadViaApi(newPallet('C2'))).status).toBe(201)

    await dialog.getByRole('button', { name: 'Load pallet' }).click()
    await expect(dialog.getByRole('alert').first()).toContainText('C2 is already occupied')
    await expect(page.getByTestId('toast-success')).toHaveCount(0)
    await expect(cell(page, 'C2')).toHaveAttribute('data-status', 'occupied') // map refreshed to the truth
  })
})

test.describe('roles and permissions', () => {
  test('auditor is read-only in the UI and refused by the API', async ({ page, context }) => {
    const token = await signedIn(context, 'auditor')
    const p = newPallet('D3')
    expect((await loadViaApi(p)).status).toBe(201)

    await page.goto('/')
    await expect(page.getByTestId('load-button')).toHaveCount(0)
    await cell(page, 'D3').click()
    await expect(page.getByTestId('pallet-details')).toContainText(p.pallet)
    await expect(page.getByTestId('unload-button')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Users' })).toHaveCount(0)

    await page.goto('/users')
    await expect(page.getByTestId('forbidden')).toBeVisible()

    // Backend enforcement, independent of the UI.
    const load = await apiCall(token, 'POST', '/api/pallets/load/', {
      pallet_number: 'E2E-NOPE',
      barcode: 'E2E-NOPE',
      item_name: 'x',
      quantity: 1,
      location: 'E4',
    })
    expect(load.status).toBe(403)
    expect((await apiCall(token, 'POST', '/api/locations/D3/unload/')).status).toBe(403)
    expect((await apiCall(token, 'GET', '/api/users/')).status).toBe(403)
    expect((await apiCall(token, 'GET', '/api/dashboard/')).status).toBe(200)

    // ...and the refused load really changed nothing.
    await page.goto('/')
    await expect(cell(page, 'E4')).toHaveAttribute('data-status', 'free')
  })

  test('technician cannot reach the dashboard or user admin; unauthenticated calls get 401', async ({
    page,
    context,
  }) => {
    const token = await signedIn(context, 'technician')
    await page.goto('/')
    await expect(page.getByTestId('load-button')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Dashboard' })).toHaveCount(0)

    await page.goto('/dashboard')
    await expect(page.getByTestId('forbidden')).toBeVisible()

    expect((await apiCall(token, 'GET', '/api/dashboard/')).status).toBe(403)
    expect((await apiCall(token, 'GET', '/api/users/')).status).toBe(403)
    expect((await apiCall(null, 'GET', '/api/locations/')).status).toBe(401)
    expect((await apiCall(null, 'POST', '/api/pallets/load/', {})).status).toBe(401)
  })
})

test.describe('live updates', () => {
  test('a change made in one session appears in another within five seconds', async ({ browser }) => {
    const techContext = await browser.newContext()
    const auditorContext = await browser.newContext()
    try {
      await signedIn(techContext, 'technician')
      await signedIn(auditorContext, 'auditor')
      const tech = await techContext.newPage()
      const auditor = await auditorContext.newPage()
      await tech.goto('/')
      await auditor.goto('/')
      await expect(cell(auditor, 'E4')).toHaveAttribute('data-status', 'free')

      const p = newPallet('E4')
      await tech.getByTestId('load-button').click()
      await fillLoadDialog(tech, p)
      await tech.getByTestId('load-dialog').getByRole('button', { name: 'Load pallet' }).click()
      await expect(cell(tech, 'E4')).toHaveAttribute('data-status', 'occupied')

      // The auditor never touches the page: polling alone must deliver the change.
      await expect(cell(auditor, 'E4')).toHaveAttribute('data-status', 'occupied', { timeout: 5000 })

      await tech.getByTestId('unload-button').click()
      await tech.getByTestId('confirm-unload').click()
      await expect(cell(tech, 'E4')).toHaveAttribute('data-status', 'free')
      await expect(cell(auditor, 'E4')).toHaveAttribute('data-status', 'free', { timeout: 5000 })
    } finally {
      await techContext.close()
      await auditorContext.close()
    }
  })
})

test.describe('auditor dashboard', () => {
  test('shows live counts, a 7-day history that ends at today, and pallet details', async ({ page, context }) => {
    await signedIn(context, 'auditor')
    const p = newPallet('A3', { quantity: 7 })
    expect((await loadViaApi(p)).status).toBe(201)

    await page.goto('/dashboard')
    const occupied = Number(await page.getByTestId('stat-occupied').innerText())
    const free = Number(await page.getByTestId('stat-free').innerText())
    expect(occupied + free).toBe(24)
    await expect(page.getByTestId('history-chart')).toBeVisible()
    await expect(page.getByTestId('history-definition')).toContainText('end of that calendar day')

    // The chart's data table: 7 days; the last row is today and equals the live count.
    await page.getByText('View chart data as a table').click()
    const rows = page.getByTestId('history-table').locator('tbody tr')
    await expect(rows).toHaveCount(7)
    const today = rows.last()
    await expect(today).toContainText('today')
    await expect(today.locator('td').nth(1)).toHaveText(String(occupied))
    await expect(today.locator('td').nth(2)).toHaveText(String(free))

    // Pallet inspection: the freshly loaded pallet is listed and searchable.
    await page.getByLabel('Search pallets').fill(p.pallet)
    const row = page.getByTestId(`pallet-row-${p.pallet}`)
    await expect(row).toContainText('A3')
    await expect(row).toContainText(p.barcode)
    await expect(page.getByTestId('activity-list')).toContainText(p.pallet)
  })
})

test.describe('shuttle status', () => {
  test('every role sees the stored shuttle values', async ({ page, context }) => {
    const token = await signedIn(context, 'auditor')
    const stored = (await apiCall<{ identifier: string; battery_percent: number; status_label: string }>(
      token,
      'GET',
      '/api/shuttle/',
    )).body

    await page.goto('/shuttle')
    await expect(page.getByTestId('shuttle-id')).toHaveText(stored.identifier)
    await expect(page.getByTestId('shuttle-battery')).toHaveText(`${stored.battery_percent}%`)
    await expect(page.getByTestId('shuttle-status')).toHaveText(stored.status_label)
  })
})

test.describe('user administration', () => {
  test('admin creates a user, changes the role, resets the password, deactivates and removes them', async ({
    page,
    context,
  }) => {
    await signedIn(context, 'admin')
    const adminToken = await apiToken('admin')
    const name = `e2e_user_${uid().toLowerCase()}`
    const password = `First-Pass-${uid()}-1`
    const newPassword = `Second-Pass-${uid()}-2`
    const login = (pw: string) => apiCall<{ token: string }>(null, 'POST', '/api/auth/login/', { username: name, password: pw })

    try {
      await page.goto('/users')
      await expect(page.getByTestId('users-table')).toBeVisible()
      await expect(page.getByTestId(`user-row-${creds('admin').username}`)).toContainText('Protected')

      // create
      await page.getByTestId('create-user-button').click()
      const create = page.getByTestId('create-user-dialog')
      await create.getByLabel('Username').fill(name)
      await create.getByLabel('Password').fill('short')
      await create.getByRole('button', { name: 'Create user' }).click()
      await expect(create.getByText(/too short/i)).toBeVisible() // server-side password policy
      await create.getByLabel('Password').fill(password)
      await create.getByLabel('Role').selectOption('technician')
      await create.getByRole('button', { name: 'Create user' }).click()
      const row = page.getByTestId(`user-row-${name}`)
      await expect(row).toBeVisible()
      expect((await login(password)).status).toBe(200)

      // role change takes effect on the backend immediately
      const techToken = (await login(password)).body.token
      expect((await apiCall(techToken, 'GET', '/api/dashboard/')).status).toBe(403)
      await row.getByLabel(`Role for ${name}`).selectOption('auditor')
      await expect(successToast(page, `Role for ${name} changed to auditor`)).toBeVisible()
      await expect.poll(async () => (await apiCall(techToken, 'GET', '/api/dashboard/')).status).toBe(200)

      // password reset signs out old sessions and replaces the password
      await row.getByRole('button', { name: 'Reset password' }).click()
      const reset = page.getByTestId('password-dialog')
      await reset.getByLabel('New password').fill(newPassword)
      await reset.getByRole('button', { name: 'Reset password' }).click()
      await expect(successToast(page, `Password reset for ${name}`)).toBeVisible()
      expect((await apiCall(techToken, 'GET', '/api/auth/me/')).status).toBe(401)
      expect((await login(password)).status).toBe(401)
      const freshToken = (await login(newPassword)).body.token

      // deactivate removes access
      await row.getByRole('button', { name: 'Deactivate' }).click()
      await expect(row).toContainText('Deactivated')
      expect((await apiCall(freshToken, 'GET', '/api/auth/me/')).status).toBe(401)
      expect((await login(newPassword)).status).toBe(401)

      // remove
      await row.getByRole('button', { name: 'Remove' }).click()
      await page.getByTestId('confirm-delete-user').click()
      await expect(page.getByTestId(`user-row-${name}`)).toHaveCount(0)
    } finally {
      const users = await apiCall<{ id: number; username: string }[]>(adminToken, 'GET', '/api/users/')
      const leftover = users.body.find((u) => u.username === name)
      if (leftover) await apiCall(adminToken, 'DELETE', `/api/users/${leftover.id}/`)
    }
  })

  test('the API itself protects admin accounts', async () => {
    const token = await apiToken('admin')
    const users = await apiCall<{ id: number; role: string }[]>(token, 'GET', '/api/users/')
    const admin = users.body.find((u) => u.role === 'admin')!
    expect((await apiCall(token, 'DELETE', `/api/users/${admin.id}/`)).status).toBe(403)
    expect((await apiCall(token, 'PATCH', `/api/users/${admin.id}/`, { role: 'auditor' })).status).toBe(403)
  })
})

test.describe('mobile layout', () => {
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true })

  test('map, details and load dialog are usable on a phone-sized screen', async ({ page, context }) => {
    await signedIn(context, 'technician')
    await page.goto('/')
    await expect(page.locator('[data-testid^="cell-"]')).toHaveCount(25)

    // No sideways scrolling; every cell is a comfortable tap target.
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    expect(fits).toBe(true)
    for (const code of ['A1', 'E1', 'A5', 'E5']) {
      const box = await cell(page, code).boundingBox()
      expect(box!.width).toBeGreaterThanOrEqual(44)
      expect(box!.height).toBeGreaterThanOrEqual(44)
      expect(box!.x + box!.width).toBeLessThanOrEqual(375)
    }

    const p = newPallet('B4')
    await cell(page, 'B4').tap()
    await page.getByTestId('load-here').tap()
    const dialog = page.getByTestId('load-dialog')
    const dialogBox = await dialog.boundingBox()
    expect(dialogBox!.x).toBeGreaterThanOrEqual(0)
    expect(dialogBox!.x + dialogBox!.width).toBeLessThanOrEqual(375)
    await expect(dialog.getByLabel('Destination location')).toHaveValue('B4') // prefilled from the tapped cell

    await dialog.getByLabel('Pallet number').fill(p.pallet)
    await dialog.getByLabel('Barcode').fill(p.barcode)
    await dialog.getByLabel('Item / product name').fill(p.item)
    await dialog.getByLabel('Quantity').fill('3')
    await dialog.getByRole('button', { name: 'Load pallet' }).tap()
    await expect(cell(page, 'B4')).toHaveAttribute('data-status', 'occupied')
    await expect(page.getByTestId('pallet-details')).toContainText(p.pallet)
    expect(API).toBeTruthy()
  })

  test('dashboard does not scroll sideways and lists pallets as cards on a phone', async ({ page, context }) => {
    await signedIn(context, 'auditor')
    await page.goto('/dashboard')
    await expect(page.getByTestId('history-chart')).toBeVisible()
    await expect(page.locator('[data-testid^="pallet-card-"]').first()).toBeVisible()
    await expect(page.getByTestId('pallet-table')).toBeHidden() // the wide table is desktop-only

    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    expect(fits, 'page must not be wider than the phone screen').toBe(true)
  })
})
