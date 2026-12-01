import { useEffect, useRef, useState } from 'react'
import CellPanel from '../components/CellPanel'
import LoadDialog from '../components/LoadDialog'
import WarehouseGrid, { Legend } from '../components/WarehouseGrid'
import { Button, Card, ErrorBanner, Modal, Spinner } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { api, type ApiError } from '../lib/api'
import { formatTime } from '../lib/format'
import type { Cell, Warehouse } from '../lib/types'
import { usePolling } from '../lib/usePolling'

/** Poll faster than the 5-second requirement so cross-session changes show up in time. */
const POLL_MS = 3000

const isNewer = (next: Warehouse, previous: Warehouse) => Date.parse(next.server_time) >= Date.parse(previous.server_time)

export default function MapPage() {
  const { can } = useAuth()
  const toast = useToast()
  const { data, setData, error, updatedAt, refresh } = usePolling<Warehouse>(api.warehouse, POLL_MS, {
    accept: isNewer,
  })

  const [selected, setSelected] = useState<string | null>(null)
  const [loadOpen, setLoadOpen] = useState(false)
  const [loadLocation, setLoadLocation] = useState('')
  const [unloadTarget, setUnloadTarget] = useState<Cell | null>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  // Apply a fresh snapshot returned by an operation, unless a newer poll already landed.
  const apply = (warehouse: Warehouse) =>
    setData((previous) => (previous && !isNewer(warehouse, previous) ? previous : warehouse))

  // On narrow screens the details panel sits below the grid; bring it into view.
  useEffect(() => {
    if (selected && window.matchMedia('(max-width: 1023px)').matches) {
      panelRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }
  }, [selected])

  if (!data) {
    return error ? (
      <div className="space-y-3">
        <ErrorBanner>{error.message}</ErrorBanner>
        <Button onClick={() => void refresh()}>Retry</Button>
      </div>
    ) : (
      <Spinner label="Loading the warehouse…" />
    )
  }

  const selectedCell = data.locations.find((c) => c.code === selected) ?? null

  function openLoad(code = '') {
    setLoadLocation(code)
    setLoadOpen(true)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Warehouse floor</h1>
          <p className="text-sm text-slate-600" data-testid="live-status">
            {error ? (
              <span className="font-semibold text-red-700">● Connection problem, showing last known state. Retrying…</span>
            ) : (
              <>
                <span className="font-semibold text-green-700">● Live</span> · updated {formatTime(updatedAt)}
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <dl className="flex gap-2 text-sm" data-testid="summary">
            <div className="rounded-lg bg-red-100 px-3 py-1.5 text-red-900">
              <dt className="inline">Occupied </dt>
              <dd className="inline font-extrabold" data-testid="count-occupied">
                {data.summary.occupied}
              </dd>
            </div>
            <div className="rounded-lg bg-green-100 px-3 py-1.5 text-green-900">
              <dt className="inline">Free </dt>
              <dd className="inline font-extrabold" data-testid="count-free">
                {data.summary.free}
              </dd>
            </div>
          </dl>
          {can.operateStock && (
            <Button onClick={() => openLoad(selectedCell?.status === 'free' ? selectedCell.code : '')} data-testid="load-button">
              Load pallet
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card>
          <WarehouseGrid cells={data.locations} selected={selected} onSelect={setSelected} />
          <div className="mt-4 border-t border-slate-100 pt-3">
            <Legend />
          </div>
        </Card>
        <div ref={panelRef} className="scroll-mt-4">
          <CellPanel cell={selectedCell} canOperate={can.operateStock} onLoadHere={openLoad} onUnload={setUnloadTarget} />
        </div>
      </div>

      {can.operateStock && (
        <>
          <LoadDialog
            key={`${loadOpen}-${loadLocation}`}
            open={loadOpen}
            cells={data.locations}
            initialLocation={loadLocation}
            onClose={() => setLoadOpen(false)}
            onStale={() => void refresh()}
            onLoaded={(result) => {
              apply(result.warehouse)
              setSelected(result.pallet.location)
              setLoadOpen(false)
              toast.push('success', result.message)
            }}
          />
          <UnloadDialog
            key={unloadTarget?.code ?? 'closed'}
            cell={unloadTarget}
            onClose={() => setUnloadTarget(null)}
            onStale={() => void refresh()}
            onUnloaded={(message, warehouse) => {
              apply(warehouse)
              setUnloadTarget(null)
              toast.push('success', message)
            }}
          />
        </>
      )}
    </div>
  )
}

function UnloadDialog({
  cell,
  onClose,
  onUnloaded,
  onStale,
}: {
  cell: Cell | null
  onClose: () => void
  onUnloaded: (message: string, warehouse: Warehouse) => void
  onStale: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function confirm() {
    if (!cell) return
    setBusy(true)
    setError(null)
    try {
      const result = await api.unload(cell.code)
      onUnloaded(result.message, result.warehouse)
    } catch (e) {
      const err = e as ApiError
      setError(err.message)
      if (err.status === 409) onStale()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={cell !== null} onClose={onClose} title={`Unload ${cell?.code ?? ''}?`} testId="unload-dialog">
      {cell?.pallet && (
        <div className="space-y-4">
          {error && <ErrorBanner>{error}</ErrorBanner>}
          <p className="text-sm text-slate-700">
            The shuttle will return pallet <strong>{cell.pallet.pallet_number}</strong> ({cell.pallet.item_name}, quantity{' '}
            {cell.pallet.quantity.toLocaleString()}) from <strong>{cell.code}</strong> to A1. The pallet then leaves warehouse
            stock.
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void confirm()} disabled={busy} data-testid="confirm-unload">
              {busy ? 'Unloading…' : 'Unload pallet'}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  )
}
