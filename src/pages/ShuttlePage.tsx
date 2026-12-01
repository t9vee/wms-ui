import { Card, ErrorBanner, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { formatDateTime } from '../lib/format'
import type { Shuttle } from '../lib/types'
import { usePolling } from '../lib/usePolling'

const STATUS_STYLE: Record<string, string> = {
  IDLE: 'bg-slate-100 text-slate-900',
  MOVING: 'bg-sky-100 text-sky-900',
  CHARGING: 'bg-amber-100 text-amber-900',
  FAULT: 'bg-red-100 text-red-900',
  OFFLINE: 'bg-slate-300 text-slate-900',
}

function batteryColor(percent: number) {
  if (percent <= 20) return 'bg-red-600'
  if (percent <= 50) return 'bg-amber-500'
  return 'bg-green-600'
}

export default function ShuttlePage() {
  const { data, error } = usePolling<Shuttle>(api.shuttle, 5000)

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold tracking-tight">Shuttle status</h1>
      {error && !data && <ErrorBanner>{error.message}</ErrorBanner>}
      {!data && !error && <Spinner label="Loading shuttle…" />}
      {data && (
        <Card className="max-w-xl" >
          <dl className="space-y-5" data-testid="shuttle-card">
            <div>
              <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">Identifier</dt>
              <dd className="text-2xl font-extrabold" data-testid="shuttle-id">
                {data.identifier}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">Status</dt>
              <dd className="mt-1">
                <span
                  data-testid="shuttle-status"
                  className={`inline-block rounded-full px-3 py-1 text-sm font-bold ${STATUS_STYLE[data.status] ?? 'bg-slate-100'}`}
                >
                  {data.status_label}
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">Battery</dt>
              <dd className="mt-1">
                <div className="flex items-center gap-3">
                  <div
                    role="progressbar"
                    aria-label="Battery level"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={data.battery_percent}
                    className="h-4 flex-1 overflow-hidden rounded-full bg-slate-200"
                  >
                    <div className={`h-full ${batteryColor(data.battery_percent)}`} style={{ width: `${data.battery_percent}%` }} />
                  </div>
                  <span className="w-12 text-right text-lg font-extrabold" data-testid="shuttle-battery">
                    {data.battery_percent}%
                  </span>
                </div>
              </dd>
            </div>
            <p className="text-xs text-slate-500">Last updated {formatDateTime(data.updated_at)}</p>
          </dl>
        </Card>
      )}
    </div>
  )
}
