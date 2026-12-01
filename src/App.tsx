import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Layout from './components/Layout'
import { Spinner } from './components/ui'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ToastProvider } from './context/ToastContext'
import LoginPage from './pages/LoginPage'
import MapPage from './pages/MapPage'
import ShuttlePage from './pages/ShuttlePage'
import UsersPage from './pages/UsersPage'

// The chart library is the heaviest dependency and only auditors/admins need it.
const DashboardPage = lazy(() => import('./pages/DashboardPage'))

function RequireAuth() {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <Spinner label="Checking your session…" />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <Layout />
}

/** UI-level gate only; the API enforces the same rules independently. */
function RequireCapability({ capability, children }: { capability: 'viewDashboard' | 'manageUsers'; children: ReactNode }) {
  const { can } = useAuth()
  if (can[capability]) return <>{children}</>
  return (
    <div role="alert" data-testid="forbidden" className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
      <h1 className="text-xl font-extrabold">You don't have access to this page</h1>
      <p className="mt-2 text-sm text-slate-600">Your role does not include this feature. Ask an administrator if you need it.</p>
      <Link to="/" className="mt-4 inline-block font-semibold text-sky-700 underline">
        Back to the map
      </Link>
    </div>
  )
}

function NotFound() {
  return (
    <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
      <h1 className="text-xl font-extrabold">Page not found</h1>
      <Link to="/" className="mt-4 inline-block font-semibold text-sky-700 underline">
        Back to the map
      </Link>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<RequireAuth />}>
              <Route index element={<MapPage />} />
              <Route path="shuttle" element={<ShuttlePage />} />
              <Route
                path="dashboard"
                element={
                  <RequireCapability capability="viewDashboard">
                    <Suspense fallback={<Spinner label="Loading dashboard…" />}>
                      <DashboardPage />
                    </Suspense>
                  </RequireCapability>
                }
              />
              <Route
                path="users"
                element={
                  <RequireCapability capability="manageUsers">
                    <UsersPage />
                  </RequireCapability>
                }
              />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}
