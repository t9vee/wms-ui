import type {
  Dashboard,
  LoadInput,
  LoginResponse,
  OperationResult,
  Role,
  Shuttle,
  User,
  Warehouse,
} from './types'

export const API_BASE_URL: string = __API_BASE_URL__

const TOKEN_KEY = 'wms.token'
// Free-tier hosts can take ~1 minute to wake from sleep, so the timeout is generous.
const REQUEST_TIMEOUT_MS = 70_000

/** Bearer token lives in localStorage (see DESIGN.md for the XSS trade-off). */
export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* storage unavailable (private mode): the session just won't survive a reload */
  }
}

export class ApiError extends Error {
  status: number
  code: string
  fields: Record<string, string[]>

  constructor(message: string, status: number, code: string, fields: Record<string, string[]> = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fields = fields
  }
}

let onUnauthorized: (() => void) | null = null
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler
}

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; auth?: boolean } = {},
): Promise<T> {
  const { method = 'GET', body, auth = true } = options
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const token = getToken()
  if (auth && token) headers.Authorization = `Bearer ${token}`

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    })
  } catch {
    throw new ApiError(
      'Cannot reach the server. Check your connection; a free-tier server may still be waking up.',
      0,
      'network_error',
    )
  } finally {
    clearTimeout(timer)
  }

  if (response.status === 204) return undefined as T

  let data: unknown = null
  try {
    data = await response.json()
  } catch {
    /* non-JSON body */
  }

  if (!response.ok) {
    const payload = (data ?? {}) as { detail?: string; code?: string; fields?: Record<string, string[]> }
    if (response.status === 401 && auth && token) onUnauthorized?.()
    throw new ApiError(
      payload.detail || `Request failed (${response.status}).`,
      response.status,
      payload.code || 'error',
      payload.fields || {},
    )
  }
  return data as T
}

export const api = {
  login: (username: string, password: string) =>
    request<LoginResponse>('/api/auth/login/', { method: 'POST', body: { username, password }, auth: false }),
  logout: () => request<void>('/api/auth/logout/', { method: 'POST' }),
  me: () => request<User>('/api/auth/me/'),

  warehouse: () => request<Warehouse>('/api/locations/'),
  load: (input: LoadInput) => request<OperationResult>('/api/pallets/load/', { method: 'POST', body: input }),
  unload: (code: string) =>
    request<OperationResult>(`/api/locations/${encodeURIComponent(code)}/unload/`, { method: 'POST' }),

  shuttle: () => request<Shuttle>('/api/shuttle/'),
  dashboard: () => request<Dashboard>('/api/dashboard/'),

  users: () => request<User[]>('/api/users/'),
  createUser: (input: { username: string; password: string; role: Exclude<Role, 'admin'> }) =>
    request<User>('/api/users/', { method: 'POST', body: input }),
  updateUser: (id: number, patch: { role?: Exclude<Role, 'admin'>; is_active?: boolean; password?: string }) =>
    request<User>(`/api/users/${id}/`, { method: 'PATCH', body: patch }),
  deleteUser: (id: number) => request<void>(`/api/users/${id}/`, { method: 'DELETE' }),
}
