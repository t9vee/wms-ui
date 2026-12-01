import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, getToken, setToken, setUnauthorizedHandler } from '../lib/api'
import type { Role, User } from '../lib/types'

interface AuthState {
  user: User | null
  /** True while the stored token is being validated on first load. */
  loading: boolean
  sessionExpired: boolean
  login: (username: string, password: string) => Promise<void>
  logout: () => Promise<void>
  can: {
    operateStock: boolean
    viewDashboard: boolean
    manageUsers: boolean
  }
}

const AuthContext = createContext<AuthState | null>(null)

const hasRole = (user: User | null, roles: Role[]) => !!user && roles.includes(user.role)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState<boolean>(() => !!getToken())
  const [sessionExpired, setSessionExpired] = useState(false)

  // Any 401 from the API (revoked/expired token, deactivated account) ends the session.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setToken(null)
      setUser(null)
      setSessionExpired(true)
    })
    return () => setUnauthorizedHandler(null)
  }, [])

  useEffect(() => {
    if (!getToken()) return
    let cancelled = false
    api
      .me()
      .then((u) => !cancelled && setUser(u))
      .catch(() => !cancelled && setToken(null))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [])

  const login = useCallback(async (username: string, password: string) => {
    const result = await api.login(username, password)
    setToken(result.token)
    setSessionExpired(false)
    setUser(result.user)
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.logout()
    } catch {
      /* token may already be invalid; clear locally regardless */
    }
    setToken(null)
    setUser(null)
    setSessionExpired(false)
  }, [])

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      sessionExpired,
      login,
      logout,
      can: {
        operateStock: hasRole(user, ['admin', 'technician']),
        viewDashboard: hasRole(user, ['admin', 'auditor']),
        manageUsers: hasRole(user, ['admin']),
      },
    }),
    [user, loading, sessionExpired, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
