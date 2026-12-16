import { useCallback, useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import { StatePlaceholder } from '../components/StatePlaceholder'
import { StatusBadge } from '../components/StatusBadge'
import { listInvoices } from '../services/api'
import { InvoiceListItem, ReviewStatus } from '../types/api'
import { formatMoney } from '../utils/formatters'

interface InvoicesPageProps {
  onOpenInvoice: (invoiceId: number) => void
}

const STATUS_OPTIONS: Array<'All' | ReviewStatus> = [
  'All',
  'Pending Review',
  'Verification Required',
  'More Information Required',
  'Approved',
  'Rejected',
]

export function InvoicesPage({ onOpenInvoice }: InvoicesPageProps) {
  const [invoices, setInvoices] = useState<InvoiceListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'All' | ReviewStatus>('All')

  const load = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const items = await listInvoices()
      setInvoices(items)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load invoices.')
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
        title="Loading invoice ledger..."
        message="Fetching all uploaded and seeded invoices from SQLite."
      />
    )
  }

  if (errorMsg) {
    return (
      <StatePlaceholder
        state="error"
        title="Could not load invoices"
        message={errorMsg}
        onAction={() => void load()}
        actionLabel="Retry"
      />
    )
  }

  const filtered = invoices.filter((inv) => {
    const matchesStatus = statusFilter === 'All' || inv.status === statusFilter
    const q = query.toLowerCase()
    const matchesQuery =
      !q ||
      (inv.supplier_name ?? '').toLowerCase().includes(q) ||
      (inv.invoice_number ?? '').toLowerCase().includes(q) ||
      inv.file_name.toLowerCase().includes(q)
    return matchesStatus && matchesQuery
  })

  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              All Invoices ({filtered.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click any invoice row to inspect extraction, Memory ON/OFF comparison, or review actions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-56">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search supplier or invoice #..."
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | ReviewStatus)}
              className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="mt-4">
            <StatePlaceholder
              state="empty"
              title="No matching invoices"
              message="Try clearing your filter or upload a new invoice PDF in Upload & Review."
            />
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">ID</th>
                  <th className="px-3 py-2.5 font-semibold">Invoice #</th>
                  <th className="px-3 py-2.5 font-semibold">Supplier</th>
                  <th className="px-3 py-2.5 font-semibold">Date</th>
                  <th className="px-3 py-2.5 font-semibold">Terms</th>
                  <th className="px-3 py-2.5 font-semibold">Bank</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Total</th>
                  <th className="px-3 py-2.5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filtered.map((inv) => (
                  <tr
                    key={inv.id}
                    onClick={() => onOpenInvoice(inv.id)}
                    className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <td className="px-3 py-2.5 font-mono text-slate-500">#{inv.id}</td>
                    <td className="px-3 py-2.5 font-mono font-medium text-slate-900 dark:text-slate-100">
                      {inv.invoice_number || inv.file_name}
                    </td>
                    <td className="px-3 py-2.5 text-slate-800 dark:text-slate-200">
                      {inv.supplier_name || 'Unknown'}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-slate-600 dark:text-slate-400">
                      {inv.invoice_date || '—'}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">
                      {inv.payment_terms || '—'}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-slate-600 dark:text-slate-400">
                      {inv.bank_last4 ? `•••• ${inv.bank_last4}` : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {inv.total_amount !== null ? formatMoney(inv.total_amount, inv.currency || 'INR') : 'Missing'}
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusBadge status={inv.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
