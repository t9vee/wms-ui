import { formatDateTime } from '../lib/format'
import type { Cell } from '../lib/types'
import { Button, Card } from './ui'

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-slate-100 py-2 last:border-0">
      <dt className="text-slate-500">{label}</dt>
      <dd className="min-w-0 break-words text-right font-semibold">{children}</dd>
    </div>
  )
}

export default function CellPanel({
  cell,
  canOperate,
  onLoadHere,
  onUnload,
}: {
  cell: Cell | null
  canOperate: boolean
  onLoadHere: (code: string) => void
  onUnload: (cell: Cell) => void
}) {
  return (
    <Card title={cell ? `Location ${cell.code}` : 'Location details'} className="h-fit">
      <div data-testid="location-panel" aria-live="polite">
        {!cell && <p className="text-sm text-slate-600">Select a location on the map to see its details.</p>}

        {cell?.status === 'transfer' && (
          <p className="text-sm text-slate-700">
            <strong>A1 is the transfer point.</strong> Pallets enter and leave the warehouse here. It never stores a pallet.
          </p>
        )}

        {cell?.status === 'free' && (
          <div className="space-y-3">
            <p className="text-sm text-slate-700">
              <span className="font-bold text-green-800">✓ Free.</span> This storage location is empty.
            </p>
            {canOperate && (
              <Button onClick={() => onLoadHere(cell.code)} data-testid="load-here">
                Load a pallet here
              </Button>
            )}
          </div>
        )}

        {cell?.status === 'occupied' && cell.pallet && (
          <div className="space-y-4">
            <p className="text-sm font-bold text-red-800">■ Occupied</p>
            <dl className="text-sm" data-testid="pallet-details">
              <Row label="Pallet number">{cell.pallet.pallet_number}</Row>
              <Row label="Barcode">
                <span className="font-mono">{cell.pallet.barcode}</span>
              </Row>
              <Row label="Item">{cell.pallet.item_name}</Row>
              <Row label="Quantity">{cell.pallet.quantity.toLocaleString()}</Row>
              <Row label="Loaded">{formatDateTime(cell.pallet.loaded_at)}</Row>
              <Row label="Loaded by">{cell.pallet.loaded_by_name || '—'}</Row>
            </dl>
            {canOperate && (
              <Button variant="danger" onClick={() => onUnload(cell)} data-testid="unload-button" className="w-full sm:w-auto">
                Unload pallet
              </Button>
            )}
          </div>
        )}
      </div>
    </Card>
  )
}
