import { useState, type FormEvent } from 'react'
import { Button, Card, ErrorBanner, Field, inputClass, Modal, RoleBadge, Spinner } from '../components/ui'
import { useToast } from '../context/ToastContext'
import { api, type ApiError } from '../lib/api'
import { formatDateTime } from '../lib/format'
import type { User } from '../lib/types'
import { usePolling } from '../lib/usePolling'

type AssignableRole = 'auditor' | 'technician'

type Dialog =
  | { kind: 'create' }
  | { kind: 'password'; user: User }
  | { kind: 'delete'; user: User }
  | null

export default function UsersPage() {
  const toast = useToast()
  const { data: users, error: loadError, refresh: load } = usePolling<User[]>(api.users, 15_000)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [busyId, setBusyId] = useState<number | null>(null)

  async function patch(user: User, change: { role?: AssignableRole; is_active?: boolean }, success: string) {
    setBusyId(user.id)
    try {
      await api.updateUser(user.id, change)
      toast.push('success', success)
      await load()
    } catch (e) {
      toast.push('error', (e as ApiError).message)
    } finally {
      setBusyId(null)
    }
  }

  if (!users) return loadError ? <ErrorBanner>{loadError.message}</ErrorBanner> : <Spinner label="Loading users…" />

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">User administration</h1>
          <p className="text-sm text-slate-600">Create accounts, assign roles, reset passwords and remove access.</p>
        </div>
        <Button onClick={() => setDialog({ kind: 'create' })} data-testid="create-user-button">
          Create user
        </Button>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] text-left text-sm" data-testid="users-table">
            <thead className="text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2 pr-3">Username</th>
                <th className="py-2 pr-3">Role</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Last login</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const protectedAccount = u.role === 'admin'
                return (
                  <tr key={u.id} className="border-t border-slate-100" data-testid={`user-row-${u.username}`}>
                    <td className="py-3 pr-3 font-semibold">{u.username}</td>
                    <td className="py-3 pr-3">
                      {protectedAccount ? (
                        <RoleBadge role={u.role} />
                      ) : (
                        <select
                          aria-label={`Role for ${u.username}`}
                          value={u.role}
                          disabled={busyId === u.id}
                          onChange={(e) =>
                            void patch(u, { role: e.target.value as AssignableRole }, `Role for ${u.username} changed to ${e.target.value}.`)
                          }
                          className="min-h-9 rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm"
                        >
                          <option value="auditor">Auditor</option>
                          <option value="technician">Technician</option>
                        </select>
                      )}
                    </td>
                    <td className="py-3 pr-3">
                      <span className={u.is_active ? 'font-semibold text-green-800' : 'font-semibold text-slate-500'}>
                        {u.is_active ? '✓ Active' : '⏸ Deactivated'}
                      </span>
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap text-slate-600">{formatDateTime(u.last_login)}</td>
                    <td className="py-3 text-right">
                      {protectedAccount ? (
                        <span className="text-xs text-slate-500">Protected</span>
                      ) : (
                        <div className="flex flex-wrap justify-end gap-2">
                          <Button
                            variant="secondary"
                            className="!min-h-9 !px-3"
                            disabled={busyId === u.id}
                            onClick={() =>
                              void patch(
                                u,
                                { is_active: !u.is_active },
                                u.is_active ? `${u.username} was deactivated and signed out.` : `${u.username} was reactivated.`,
                              )
                            }
                          >
                            {u.is_active ? 'Deactivate' : 'Reactivate'}
                          </Button>
                          <Button variant="secondary" className="!min-h-9 !px-3" onClick={() => setDialog({ kind: 'password', user: u })}>
                            Reset password
                          </Button>
                          <Button variant="danger" className="!min-h-9 !px-3" onClick={() => setDialog({ kind: 'delete', user: u })}>
                            Remove
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <CreateUserDialog
        key={`create-${dialog?.kind === 'create'}`}
        open={dialog?.kind === 'create'}
        onClose={() => setDialog(null)}
        onDone={(name) => {
          setDialog(null)
          toast.push('success', `User ${name} created.`)
          void load()
        }}
      />
      <PasswordDialog
        key={`pw-${dialog?.kind === 'password' ? dialog.user.id : 'closed'}`}
        user={dialog?.kind === 'password' ? dialog.user : null}
        onClose={() => setDialog(null)}
        onDone={(name) => {
          setDialog(null)
          toast.push('success', `Password reset for ${name}. Their sessions were signed out.`)
        }}
      />
      <DeleteDialog
        key={`del-${dialog?.kind === 'delete' ? dialog.user.id : 'closed'}`}
        user={dialog?.kind === 'delete' ? dialog.user : null}
        onClose={() => setDialog(null)}
        onDone={(name) => {
          setDialog(null)
          toast.push('success', `User ${name} was removed.`)
          void load()
        }}
      />
    </div>
  )
}

function CreateUserDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (name: string) => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<AssignableRole>('technician')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setFieldErrors({})
    try {
      const user = await api.createUser({ username: username.trim(), password, role })
      setUsername('')
      setPassword('')
      onDone(user.username)
    } catch (err) {
      const apiError = err as ApiError
      setFieldErrors(apiError.fields)
      setError(apiError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Create user" testId="create-user-dialog">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <ErrorBanner>{error}</ErrorBanner>}
        <Field label="Username" htmlFor="new-username" error={fieldErrors.username?.[0]}>
          <input id="new-username" name="username" autoFocus autoComplete="off" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} className={inputClass(!!fieldErrors.username)} />
        </Field>
        <Field label="Password" htmlFor="new-password" error={fieldErrors.password?.[0]} hint="At least 10 characters; avoid common or all-numeric passwords.">
          <input id="new-password" name="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass(!!fieldErrors.password)} />
        </Field>
        <Field label="Role" htmlFor="new-role" error={fieldErrors.role?.[0]}>
          <select id="new-role" name="role" value={role} onChange={(e) => setRole(e.target.value as AssignableRole)} className={inputClass()}>
            <option value="technician">Technician (load / unload)</option>
            <option value="auditor">Auditor (read-only + dashboard)</option>
          </select>
        </Field>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" disabled={busy || !username || !password}>{busy ? 'Creating…' : 'Create user'}</Button>
        </div>
      </form>
    </Modal>
  )
}

function PasswordDialog({ user, onClose, onDone }: { user: User | null; onClose: () => void; onDone: (name: string) => void }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    setBusy(true)
    setError(null)
    try {
      await api.updateUser(user.id, { password })
      onDone(user.username)
    } catch (err) {
      const apiError = err as ApiError
      setError(apiError.fields.password?.[0] ?? apiError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={user !== null} onClose={onClose} title={`Reset password for ${user?.username ?? ''}`} testId="password-dialog">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <ErrorBanner>{error}</ErrorBanner>}
        <Field label="New password" htmlFor="reset-password" hint="Existing sessions for this user are signed out.">
          <input id="reset-password" type="password" autoFocus autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass(!!error)} />
        </Field>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" disabled={busy || !password}>{busy ? 'Saving…' : 'Reset password'}</Button>
        </div>
      </form>
    </Modal>
  )
}

function DeleteDialog({ user, onClose, onDone }: { user: User | null; onClose: () => void; onDone: (name: string) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function confirm() {
    if (!user) return
    setBusy(true)
    setError(null)
    try {
      await api.deleteUser(user.id)
      onDone(user.username)
    } catch (err) {
      setError((err as ApiError).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={user !== null} onClose={onClose} title={`Remove ${user?.username ?? ''}?`} testId="delete-user-dialog">
      <div className="space-y-4">
        {error && <ErrorBanner>{error}</ErrorBanner>}
        <p className="text-sm text-slate-700">
          This permanently removes the account and ends all its sessions. Pallets it loaded keep its username in their history.
          To keep the account but block sign-in, use Deactivate instead.
        </p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="danger" onClick={() => void confirm()} disabled={busy} data-testid="confirm-delete-user">
            {busy ? 'Removing…' : 'Remove user'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
