import { expect, type BrowserContext, type Locator, type Page } from '@playwright/test'

export const API = (process.env.API_BASE_URL || process.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(
  /\/+$/,
  '',
)

export type RoleName = 'admin' | 'auditor' | 'technician'

/** Credentials come from the environment only; nothing is hard-coded or committed. */
export function creds(role: RoleName) {
  const key = role.toUpperCase()
  const username = process.env[`EVAL_${key}_USERNAME`] || `demo_${role}`
  const password = process.env[`EVAL_${key}_PASSWORD`]
  if (!password) {
    throw new Error(`EVAL_${key}_PASSWORD is not set. Export the demo passwords used by \`manage.py seed_demo\`.`)
  }
  return { username, password }
}

export async function apiCall<T = unknown>(
  token: string | null,
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; body: T }> {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await response.text()
  return { status: response.status, body: (text ? JSON.parse(text) : null) as T }
}

// One login per role per worker keeps us well under the API's login rate limit.
const tokens = new Map<RoleName, string>()
export async function apiToken(role: RoleName): Promise<string> {
  const cached = tokens.get(role)
  if (cached) return cached
  const { username, password } = creds(role)
  const res = await apiCall<{ token: string }>(null, 'POST', '/api/auth/login/', { username, password })
  expect(res.status, `API login for ${role}`).toBe(200)
  tokens.set(role, res.body.token)
  return res.body.token
}

/** Start a page already signed in (token injected like a previous session). */
export async function signedIn(context: BrowserContext, role: RoleName): Promise<string> {
  const token = await apiToken(role)
  await context.addInitScript((t) => {
    try {
      localStorage.setItem('wms.token', t)
    } catch {
      /* ignore */
    }
  }, token)
  return token
}

export const uid = () => Math.random().toString(36).slice(2, 8).toUpperCase()

/** Unload every pallet these tests created, so runs are repeatable and leave demo data alone. */
export async function cleanupE2EPallets() {
  const token = await apiToken('technician')
  const state = await apiCall<{ locations: { code: string; pallet: { pallet_number: string } | null }[] }>(
    token,
    'GET',
    '/api/locations/',
  )
  for (const cell of state.body.locations) {
    if (cell.pallet?.pallet_number.startsWith('E2E-')) {
      await apiCall(token, 'POST', `/api/locations/${cell.code}/unload/`)
    }
  }
}

export interface PalletInput {
  pallet: string
  barcode: string
  item: string
  quantity: number
  location: string
}

export function newPallet(location: string, overrides: Partial<PalletInput> = {}): PalletInput {
  const id = uid()
  return {
    pallet: `E2E-${id}`,
    barcode: `E2EBC${id}`,
    item: `Test item ${id}`,
    quantity: 12,
    location,
    ...overrides,
  }
}

export async function loadViaApi(p: PalletInput) {
  return apiCall(await apiToken('technician'), 'POST', '/api/pallets/load/', {
    pallet_number: p.pallet,
    barcode: p.barcode,
    item_name: p.item,
    quantity: p.quantity,
    location: p.location,
  })
}

export const cell = (page: Page, code: string): Locator => page.getByTestId(`cell-${code}`)

/** Toasts stack, so always match by text instead of assuming there is only one on screen. */
export const successToast = (page: Page, text: string | RegExp): Locator =>
  page.getByTestId('toast-success').filter({ hasText: text })

export async function fillLoadDialog(page: Page, p: PalletInput) {
  const dialog = page.getByTestId('load-dialog')
  await dialog.getByLabel('Pallet number').fill(p.pallet)
  await dialog.getByLabel('Barcode').fill(p.barcode)
  await dialog.getByLabel('Item / product name').fill(p.item)
  await dialog.getByLabel('Quantity').fill(String(p.quantity))
  await dialog.getByLabel('Destination location').selectOption(p.location)
  return dialog
}

export async function count(page: Page, which: 'occupied' | 'free'): Promise<number> {
  return Number(await page.getByTestId(`count-${which}`).innerText())
}
