import { AlertSeverity, ReviewStatus } from '../types/preview'

export function StatusBadge({ status }: { status: ReviewStatus }) {
  const styles: Record<ReviewStatus, string> = {
    'Pending Review': 'bg-slate-100 text-slate-700 border-slate-300',
    'Verification Required': 'bg-red-50 text-red-700 border-red-200',
    'More Information Required': 'bg-amber-50 text-amber-800 border-amber-200',
    Approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Rejected: 'bg-red-50 text-red-700 border-red-200',
  }

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-medium ${styles[status]}`}
    >
      {status}
    </span>
  )
}

export function SeverityBadge({ severity }: { severity: AlertSeverity }) {
  const styles: Record<AlertSeverity, string> = {
    Info: 'bg-sky-50 text-sky-700 border-sky-200',
    Warning: 'bg-amber-50 text-amber-800 border-amber-200',
    Critical: 'bg-red-50 text-red-700 border-red-200',
  }

  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${styles[severity]}`}
    >
      {severity}
    </span>
  )
}
