export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

export function formatTime(date: Date | null): string {
  return date ? date.toLocaleTimeString(undefined, { timeStyle: 'medium' }) : '—'
}

/** 'YYYY-MM-DD' (a calendar day chosen by the server) -> 'Mon 24 Nov', without timezone shifts. */
export function formatDay(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
}

/** 'YYYY-MM-DD' -> '30 Nov': short enough for seven chart labels on a phone. */
export function formatShortDay(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

export function daysSince(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000))
}

export const ROLE_LABEL = { admin: 'Admin', auditor: 'Auditor', technician: 'Technician' } as const
