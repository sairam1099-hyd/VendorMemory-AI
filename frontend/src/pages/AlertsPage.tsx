import { useCallback, useEffect, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { AlertCard } from '../components/AlertCard'
import { StatePlaceholder } from '../components/StatePlaceholder'
import { StatusBadge } from '../components/StatusBadge'
import { getAlerts } from '../services/api'
import { ActiveAlertItem, AlertSeverity } from '../types/api'

interface AlertsPageProps {
  onOpenInvoice: (invoiceId: number) => void
}

export function AlertsPage({ onOpenInvoice }: AlertsPageProps) {
  const [alerts, setAlerts] = useState<ActiveAlertItem[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [severityFilter, setSeverityFilter] = useState<'All' | AlertSeverity>('All')

  const load = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const items = await getAlerts()
      setAlerts(items)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load alerts.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  if (loading) {
    return (
      <StatePlaceholder
        state="loading"
        title="Checking active invoices for deterministic alerts..."
        message="Running Memory ON rules against pending and verification-required invoices."
      />
    )
  }

  if (errorMsg) {
    return (
      <StatePlaceholder
        state="error"
        title="Could not load alerts"
        message={errorMsg}
        onAction={() => void load()}
        actionLabel="Retry"
      />
    )
  }

  const visible = alerts.filter((a) => severityFilter === 'All' || a.severity === severityFilter)

  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Active Deterministic Alerts ({visible.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Aggregated across all unfinalized invoices, sorted by severity.
          </p>
        </div>
        <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5">
          {(['All', 'Critical', 'Warning', 'Info'] as const).map((sev) => (
            <button
              key={sev}
              type="button"
              onClick={() => setSeverityFilter(sev)}
              className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                severityFilter === sev
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {sev}
            </button>
          ))}
        </div>
      </section>

      {visible.length === 0 ? (
        <StatePlaceholder
          state="empty"
          title="No active alerts"
          message="There are currently no unfinalized invoices triggering alerts in this severity filter."
          onAction={() => void load()}
          actionLabel="Refresh Alerts"
        />
      ) : (
        <div className="space-y-3">
          {visible.map((item, idx) => (
            <div
              key={`${item.invoice_id}-${idx}`}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {item.invoice_number || `Invoice #${item.invoice_id}`}
                  </span>
                  <span className="text-slate-500">•</span>
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {item.supplier_name || 'Unknown Supplier'}
                  </span>
                  <StatusBadge status={item.invoice_status} />
                </div>
                <button
                  type="button"
                  onClick={() => onOpenInvoice(item.invoice_id)}
                  className="inline-flex items-center gap-1 rounded-md bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
                >
                  Review Invoice
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <AlertCard alert={item} />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
