import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Button, RoleBadge } from './ui'

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition ${
    isActive ? 'bg-white text-slate-900' : 'text-slate-200 hover:bg-slate-700'
  }`

export default function Layout() {
  const { user, can, logout } = useAuth()

  return (
    <div className="min-h-dvh">
      <header className="bg-slate-900 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
          <div className="flex items-center gap-2 text-lg font-extrabold tracking-tight">
            <span aria-hidden>▦</span> Warehouse
          </div>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-2 text-sm" data-testid="current-user">
              <span className="font-semibold">{user?.username}</span>
              {user && <RoleBadge role={user.role} />}
            </span>
            <Button variant="ghost" className="!text-white hover:!bg-slate-700" onClick={() => void logout()}>
              Log out
            </Button>
          </div>
          <nav aria-label="Main" className="-mx-1 flex w-full gap-1 overflow-x-auto pb-1 sm:w-auto sm:pb-0">
            <NavLink to="/" end className={linkClass}>
              Map
            </NavLink>
            <NavLink to="/shuttle" className={linkClass}>
              Shuttle
            </NavLink>
            {can.viewDashboard && (
              <NavLink to="/dashboard" className={linkClass}>
                Dashboard
              </NavLink>
            )}
            {can.manageUsers && (
              <NavLink to="/users" className={linkClass}>
                Users
              </NavLink>
            )}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-5 sm:py-6">
        <Outlet />
      </main>
    </div>
  )
}
