import { useCallback, useEffect, useRef, useState } from 'react'
import type { ApiError } from './api'

interface Options<T> {
  /** Return false to discard a response (e.g. older than what we already show). */
  accept?: (next: T, previous: T) => boolean
  enabled?: boolean
}

/**
 * Fetches immediately, then every `intervalMs` while the tab is visible, and again
 * whenever the tab regains focus. Requests never overlap, and a failed poll keeps the
 * last good data on screen while exposing `error`.
 */
export function usePolling<T>(fetcher: () => Promise<T>, intervalMs: number, options: Options<T> = {}) {
  const { accept, enabled = true } = options
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const inFlight = useRef(false)
  const fetcherRef = useRef(fetcher)
  const acceptRef = useRef(accept)

  useEffect(() => {
    fetcherRef.current = fetcher
    acceptRef.current = accept
  })

  const refresh = useCallback(async () => {
    if (inFlight.current) return
    inFlight.current = true
    try {
      const next = await fetcherRef.current()
      setData((previous) => {
        const check = acceptRef.current
        return previous !== null && check && !check(next, previous) ? previous : next
      })
      setError(null)
      setUpdatedAt(new Date())
    } catch (e) {
      setError(e as ApiError)
    } finally {
      inFlight.current = false
    }
  }, [])

  useEffect(() => {
    if (!enabled) return
    void refresh()
    const tick = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    const id = window.setInterval(tick, intervalMs)
    document.addEventListener('visibilitychange', tick)
    window.addEventListener('focus', tick)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
      window.removeEventListener('focus', tick)
    }
  }, [enabled, intervalMs, refresh])

  return { data, setData, error, updatedAt, refresh }
}
