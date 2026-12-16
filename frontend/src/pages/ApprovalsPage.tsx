import { useCallback, useEffect, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { StatePlaceholder } from '../components/StatePlaceholder'
import { StatusBadge } from '../components/StatusBadge'
import { listInvoices } from '../services/api'
import { InvoiceListItem } from '../types/api'
import { formatMoney } from '../utils/formatters'

interface ApprovalsPageProps {
  onOpenInvoice: (invoiceId: number) => void
}

export function ApprovalsPage({ onOpenInvoice }: ApprovalsPageProps) {
  const [queue, setQueue] = useState<InvoiceListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const all = await listInvoices()
      const pending = all.filter((i) => i.status !== 'Approved' && i.status !== 'Rejected')
      const priority: Record<string, number> = {
        'Verification Required': 0,
        'More Information Required': 1,
        'Pending Review': 2,
      }
      pending.sort((a, b) => (priority[a.status] ?? 3) - (priority[b.status] ?? 3))
      setQueue(pending)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load approvals queue.')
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
        title="Loading Approvals Queue..."
        message="Fetching invoices awaiting human review or independent verification."
      />
    )
  }

  if (errorMsg) {
    return (
      <StatePlaceholder
        state="error"
        title="Could not load Approvals Queue"
        message={errorMsg}
        onAction={() => void load()}
        actionLabel="Retry"
      />
    )
  }

  if (queue.length === 0) {
    return (
      <StatePlaceholder
        state="empty"
        title="Approvals queue is clear"
        message="All uploaded invoices have been reviewed and finalized."
        onAction={() => void load()}
        actionLabel="Refresh Queue"
      />
    )
  }

  return (
    <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Approvals Queue ({queue.length})
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Prioritizes Critical verification-required items first. A human reviewer always decides.
        </p>
      </div>

      <div className="mt-4 space-y-3">
        {queue.map((inv) => (
          <div
            key={inv.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-700 p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {inv.invoice_number || inv.file_name}
                </span>
                <StatusBadge status={inv.status} />
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-400">
                {inv.supplier_name || 'Unknown Supplier'} • Date: {inv.invoice_date || 'Missing'} • Terms:{' '}
                {inv.payment_terms || 'Missing'}
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="text-right">
                <div className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {inv.total_amount !== null ? formatMoney(inv.total_amount, inv.currency || 'INR') : 'Missing'}
                </div>
                <div className="text-[11px] font-mono text-slate-500">
                  Bank: {inv.bank_last4 ? `•••• ${inv.bank_last4}` : 'None'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenInvoice(inv.id)}
                className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-3 py-2 text-xs font-medium text-white hover:bg-teal-800"
              >
                Open Review
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
