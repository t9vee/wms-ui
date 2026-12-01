import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { Button, ErrorBanner, Field, inputClass } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import type { ApiError } from '../lib/api'

export default function LoginPage() {
  const { user, login, sessionExpired } = useAuth()
  const location = useLocation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [slow, setSlow] = useState(false)

  // Free-tier servers sleep; tell the user why a login might take a while.
  useEffect(() => {
    if (!busy) return
    const id = window.setTimeout(() => setSlow(true), 5000)
    return () => {
      window.clearTimeout(id)
      setSlow(false)
    }
  }, [busy])

  if (user) {
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={from && from !== '/login' ? from : '/'} replace />
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await login(username.trim(), password)
    } catch (e) {
      setError((e as ApiError).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-900 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl sm:p-8">
        <div className="mb-6 text-center">
          <div aria-hidden className="text-4xl">
            ▦
          </div>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight">Warehouse Management</h1>
          <p className="text-sm text-slate-600">Sign in to continue</p>
        </div>

        <form onSubmit={submit} className="space-y-4" data-testid="login-form">
          {sessionExpired && !error && <ErrorBanner>Your session ended. Please sign in again.</ErrorBanner>}
          {error && <ErrorBanner>{error}</ErrorBanner>}
          <Field label="Username" htmlFor="username">
            <input
              id="username"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              autoFocus
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className={inputClass()}
            />
          </Field>
          <Field label="Password" htmlFor="password">
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass()}
            />
          </Field>
          <Button type="submit" disabled={busy || !username || !password} className="w-full">
            {busy ? 'Signing in…' : 'Sign in'}
          </Button>
          {slow && (
            <p role="status" className="text-center text-xs text-slate-600">
              The free-tier server may be waking up. This can take up to a minute.
            </p>
          )}
        </form>
      </div>
    </div>
  )
}
