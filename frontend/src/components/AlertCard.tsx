import { AlertOctagon, AlertTriangle, Info } from 'lucide-react'
import { DeterministicAlert } from '../types/api'
import { SeverityBadge } from './StatusBadge'

export function AlertCard({ alert }: { alert: DeterministicAlert }) {
  const borderColor =
    alert.severity === 'Critical'
      ? 'border-l-red-600 border-red-200 bg-red-50/40'
      : alert.severity === 'Warning'
        ? 'border-l-amber-500 border-amber-200 bg-amber-50/30'
        : 'border-l-sky-600 border-slate-200 bg-slate-50/60'

  const Icon =
    alert.severity === 'Critical' ? AlertOctagon : alert.severity === 'Warning' ? AlertTriangle : Info

  const iconColor =
    alert.severity === 'Critical'
      ? 'text-red-700'
      : alert.severity === 'Warning'
        ? 'text-amber-700'
        : 'text-sky-700'

  return (
    <div className={`rounded-lg border border-l-4 p-3.5 ${borderColor}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${iconColor}`} />
          <div>
            <div className="text-sm font-semibold text-slate-900">{alert.title}</div>
            <div className="mt-0.5 text-xs text-slate-500">{alert.category}</div>
          </div>
        </div>
        <SeverityBadge severity={alert.severity} />
      </div>

      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
        <div className="rounded bg-white border border-slate-200 px-2.5 py-1.5">
          <div className="text-[11px] font-medium text-slate-500">Current Invoice</div>
          <div className="mt-0.5 font-medium text-slate-900 tabular-nums">{alert.current_value}</div>
        </div>
        <div className="rounded bg-white border border-slate-200 px-2.5 py-1.5">
          <div className="text-[11px] font-medium text-slate-500">Previous Verified</div>
          <div className="mt-0.5 font-medium text-slate-900 tabular-nums">{alert.previous_verified_value}</div>
        </div>
      </div>

      <div className="mt-2.5 rounded bg-slate-100 px-2.5 py-2 text-xs text-slate-700">
        <span className="font-semibold text-slate-800">Evidence: </span>
        {alert.evidence}
      </div>

      <div className="mt-2 text-xs text-slate-700">
        <span className="font-semibold text-slate-900">Recommended Action: </span>
        {alert.recommended_action}
      </div>
    </div>
  )
}
