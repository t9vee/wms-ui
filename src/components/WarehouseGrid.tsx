import type { Cell } from '../lib/types'

const COLUMNS = ['A', 'B', 'C', 'D', 'E']
const ROWS = [1, 2, 3, 4, 5]

function describe(cell: Cell): string {
  if (cell.status === 'transfer') return `${cell.code}, transfer point`
  if (cell.status === 'occupied') return `${cell.code}, occupied by pallet ${cell.pallet?.pallet_number}`
  return `${cell.code}, free`
}

const STATUS_STYLE: Record<Cell['status'], string> = {
  free: 'border-green-700 bg-green-100 text-green-950 hover:bg-green-200',
  occupied: 'border-red-700 bg-red-100 text-red-950 hover:bg-red-200',
  transfer: 'transfer-hatch border-dashed border-slate-700 text-slate-900 hover:brightness-95',
}

const STATUS_TEXT: Record<Cell['status'], string> = {
  free: '✓ FREE',
  occupied: '■ OCCUPIED',
  transfer: '⇄ TRANSFER',
}

export default function WarehouseGrid({
  cells,
  selected,
  onSelect,
}: {
  cells: Cell[]
  selected: string | null
  onSelect: (code: string) => void
}) {
  const byCode = new Map(cells.map((c) => [c.code, c]))

  return (
    <div role="group" aria-label="Warehouse floor, 5 by 5 grid" className="w-full">
      <div className="grid grid-cols-[1.5rem_repeat(5,minmax(0,1fr))] gap-1.5 sm:grid-cols-[2rem_repeat(5,minmax(0,1fr))] sm:gap-2">
        <div />
        {COLUMNS.map((col) => (
          <div key={col} aria-hidden className="text-center text-xs font-bold text-slate-500 sm:text-sm">
            {col}
          </div>
        ))}
        {ROWS.map((row) => (
          <RowCells key={row} row={row} byCode={byCode} selected={selected} onSelect={onSelect} />
        ))}
      </div>
    </div>
  )
}

function RowCells({
  row,
  byCode,
  selected,
  onSelect,
}: {
  row: number
  byCode: Map<string, Cell>
  selected: string | null
  onSelect: (code: string) => void
}) {
  return (
    <>
      <div aria-hidden className="flex items-center justify-center text-xs font-bold text-slate-500 sm:text-sm">
        {row}
      </div>
      {COLUMNS.map((col) => {
        const cell = byCode.get(`${col}${row}`)
        if (!cell) return <div key={col} />
        const isSelected = selected === cell.code
        return (
          <button
            key={cell.code}
            type="button"
            onClick={() => onSelect(cell.code)}
            aria-label={describe(cell)}
            aria-pressed={isSelected}
            data-testid={`cell-${cell.code}`}
            data-status={cell.status}
            className={`relative flex aspect-square min-h-14 min-w-0 flex-col items-center justify-center overflow-hidden rounded-lg border-2 p-0.5 text-center transition focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-400 ${STATUS_STYLE[cell.status]} ${
              isSelected ? 'ring-4 ring-sky-500 ring-offset-1' : ''
            }`}
          >
            <span className="text-base font-extrabold leading-none sm:text-xl">{cell.code}</span>
            <span className="mt-1 text-[0.6rem] font-bold leading-none tracking-wide sm:text-[0.7rem]">
              {STATUS_TEXT[cell.status]}
            </span>
            {cell.pallet && (
              <span className="mt-0.5 hidden max-w-full truncate px-1 font-mono text-[0.65rem] leading-none sm:block">
                {cell.pallet.pallet_number}
              </span>
            )}
          </button>
        )
      })}
    </>
  )
}

export function Legend() {
  return (
    <ul aria-label="Legend" className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-700">
      <li className="flex items-center gap-2">
        <span aria-hidden className="inline-block h-5 w-5 rounded border-2 border-green-700 bg-green-100" />
        <span>
          <strong>✓ Free</strong> storage location
        </span>
      </li>
      <li className="flex items-center gap-2">
        <span aria-hidden className="inline-block h-5 w-5 rounded border-2 border-red-700 bg-red-100" />
        <span>
          <strong>■ Occupied</strong> (holds a pallet)
        </span>
      </li>
      <li className="flex items-center gap-2">
        <span aria-hidden className="transfer-hatch inline-block h-5 w-5 rounded border-2 border-dashed border-slate-700" />
        <span>
          <strong>⇄ Transfer point</strong> (A1, no storage)
        </span>
      </li>
    </ul>
  )
}
