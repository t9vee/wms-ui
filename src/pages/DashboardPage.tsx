import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, ErrorBanner, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { daysSince, formatDateTime, formatDay, formatShortDay } from '../lib/format'
import type { Dashboard } from '../lib/types'
import { usePolling } from '../lib/usePolling'

function Stat({ label, value, testId, tone = 'slate' }: { label: string; value: string | number; testId: string; tone?: string }) {
  const tones: Record<string, string> = {
    slate: 'bg-white',
    red: 'bg-red-50 border-red-200',
    green: 'bg-green-50 border-green-200',
  }
  return (
    <div className={`rounded-xl border border-slate-200 p-4 ${tones[tone]}`}>
      <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 text-3xl font-extrabold" data-testid={testId}>
        {value}
      </dd>
    </div>
  )
}

export default function DashboardPage() {
  const { data, error } = usePolling<Dashboard>(api.dashboard, 10_000)
  const [query, setQuery] = useState('')

  const chartData = useMemo(
    () =>
      data?.history.map((h) => ({
        label: h.is_today ? 'Today' : formatShortDay(h.date),
        Occupied: h.occupied,
        Free: h.free,
      })) ?? [],
    [data],
  )

  const pallets = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!data) return []
    if (!q) return data.pallets
    return data.pallets.filter((p) =>
      [p.pallet_number, p.barcode, p.item_name, p.location].some((v) => v.toLowerCase().includes(q)),
    )
  }, [data, query])

  if (!data) {
    return error ? <ErrorBanner>{error.message}</ErrorBanner> : <Spinner label="Loading dashboard…" />
  }
  const s = data.summary

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Auditor dashboard</h1>
        <p className="text-sm text-slate-600">Read-only view of occupancy, pallets and recent movements.</p>
      </div>
      {error && <ErrorBanner>Connection problem, showing the last loaded data. Retrying…</ErrorBanner>}

      <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Stat label="Occupied" value={s.occupied} testId="stat-occupied" tone="red" />
        <Stat label="Free" value={s.free} testId="stat-free" tone="green" />
        <Stat label="Utilisation" value={`${s.utilisation_percent}%`} testId="stat-utilisation" />
        <Stat label="Units in stock" value={s.total_units.toLocaleString()} testId="stat-units" />
        <Stat label="Loaded today" value={s.loaded_today} testId="stat-loaded-today" />
        <Stat label="Unloaded today" value={s.unloaded_today} testId="stat-unloaded-today" />
      </dl>

      <Card title="Occupancy over the past 7 days">
        <div className="h-72 w-full" data-testid="history-chart" role="img" aria-label="Stacked bar chart of occupied and free storage locations for each of the last seven days">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={0} tickMargin={6} />
              <YAxis allowDecimals={false} domain={[0, s.capacity]} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="Occupied" stackId="cap" fill="#b91c1c" />
              <Bar dataKey="Free" stackId="cap" fill="#16a34a" />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-3 text-sm text-slate-600" data-testid="history-definition">
          {data.history_definition}
        </p>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-semibold text-slate-800">View chart data as a table</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[20rem] text-left" data-testid="history-table">
              <thead className="text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-1 pr-4">Day</th>
                  <th className="py-1 pr-4">Occupied</th>
                  <th className="py-1">Free</th>
                </tr>
              </thead>
              <tbody>
                {data.history.map((h) => (
                  <tr key={h.date} className="border-t border-slate-100">
                    <td className="py-1 pr-4">
                      {formatDay(h.date)}
                      {h.is_today ? ' (today, live)' : ''}
                    </td>
                    <td className="py-1 pr-4">{h.occupied}</td>
                    <td className="py-1">{h.free}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </Card>

      {/* min-w-0 + minmax(0,1fr): without them a wide child stretches the whole page past the phone screen. */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card
          className="min-w-0"
          title={`Pallets in stock (${data.pallets.length})`}
          action={
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search pallets"
              aria-label="Search pallets"
              className="min-h-10 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-base sm:w-72 sm:text-sm"
            />
          }
        >
          {/* Phones get one card per pallet; the full table appears from the sm breakpoint up. */}
          <ul className="space-y-2 sm:hidden" data-testid="pallet-cards">
            {pallets.map((p) => (
              <li key={p.id} data-testid={`pallet-card-${p.pallet_number}`} className="rounded-lg border border-slate-200 p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-base font-extrabold">{p.location}</span>
                  <span className="min-w-0 truncate font-mono text-xs">{p.pallet_number}</span>
                </div>
                <div className="mt-1 font-semibold">
                  {p.item_name} ×{p.quantity.toLocaleString()}
                </div>
                <div className="mt-1 break-words text-xs text-slate-500">
                  Barcode <span className="font-mono">{p.barcode}</span> · Loaded {formatDateTime(p.loaded_at)} · {daysSince(p.loaded_at)} d in stock
                </div>
              </li>
            ))}
            {pallets.length === 0 && (
              <li className="py-6 text-center text-slate-500">
                {data.pallets.length === 0 ? 'The warehouse is empty.' : 'No pallets match your search.'}
              </li>
            )}
          </ul>
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[40rem] text-left text-sm" data-testid="pallet-table">
              <thead className="text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Location</th>
                  <th className="py-2 pr-3">Pallet</th>
                  <th className="py-2 pr-3">Barcode</th>
                  <th className="py-2 pr-3">Item</th>
                  <th className="py-2 pr-3 text-right">Qty</th>
                  <th className="py-2 pr-3">Loaded</th>
                  <th className="py-2 text-right">Days</th>
                </tr>
              </thead>
              <tbody>
                {pallets.map((p) => (
                  <tr key={p.id} className="border-t border-slate-100" data-testid={`pallet-row-${p.pallet_number}`}>
                    <td className="py-2 pr-3 font-bold">{p.location}</td>
                    <td className="py-2 pr-3 font-mono">{p.pallet_number}</td>
                    <td className="py-2 pr-3 font-mono text-xs">{p.barcode}</td>
                    <td className="py-2 pr-3">{p.item_name}</td>
                    <td className="py-2 pr-3 text-right">{p.quantity.toLocaleString()}</td>
                    <td className="py-2 pr-3 whitespace-nowrap">{formatDateTime(p.loaded_at)}</td>
                    <td className="py-2 text-right">{daysSince(p.loaded_at)}</td>
                  </tr>
                ))}
                {pallets.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-slate-500">
                      {data.pallets.length === 0 ? 'The warehouse is empty.' : 'No pallets match your search.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="Recent activity" className="min-w-0">
          <ul className="space-y-3 text-sm" data-testid="activity-list">
            {data.recent_activity.map((e, i) => (
              <li key={`${e.at}-${i}`} className="flex gap-3">
                <span
                  className={`mt-0.5 h-fit rounded px-1.5 py-0.5 text-xs font-bold ${
                    e.type === 'load' ? 'bg-green-100 text-green-900' : 'bg-red-100 text-red-900'
                  }`}
                >
                  {e.type === 'load' ? '▲ LOAD' : '▼ UNLOAD'}
                </span>
                <span className="min-w-0">
                  <span className="font-semibold">{e.pallet_number}</span> · {e.location} · {e.item_name} ×{e.quantity.toLocaleString()}
                  <span className="block text-xs text-slate-500">
                    {formatDateTime(e.at)} by {e.by}
                  </span>
                </span>
              </li>
            ))}
            {data.recent_activity.length === 0 && <li className="text-slate-500">No activity yet.</li>}
          </ul>
        </Card>
      </div>
    </div>
  )
}
