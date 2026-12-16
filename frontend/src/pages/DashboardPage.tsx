import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, BrainCircuit, CheckCircle2, Clock, ShieldAlert } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { StatePlaceholder } from '../components/StatePlaceholder'
import { StatusBadge } from '../components/StatusBadge'
import { getDashboard } from '../services/api'
import { DashboardSummary } from '../types/api'
import { formatMoney } from '../utils/formatters'

interface DashboardPageProps {
  onOpenInvoice: (invoiceId: number) => void
  onNavigateUpload: () => void
}

export function DashboardPage({ onOpenInvoice, onNavigateUpload }: DashboardPageProps) {
  const [data, setData] = useState<DashboardSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const d = await getDashboard()
      setData(d)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load dashboard.')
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
        title="Loading Accounts Payable dashboard..."
        message="Aggregating invoice counts, currency-grouped totals, and Hindsight memory stats."
      />
    )
  }

  if (errorMsg || !data) {
    return (
      <StatePlaceholder
        state="error"
        title="Could not load dashboard"
        message={errorMsg ?? 'Backend unavailable.'}
        onAction={() => void load()}
        actionLabel="Retry"
      />
    )
  }

  const { counts, currency_totals, recent_invoices } = data

  return (
    <div className="space-y-5">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Total Invoices"
          value={String(counts.total_invoices)}
          sub={`${counts.suppliers_count} active supplier(s)`}
          icon={Clock}
          tone="slate"
        />
        <KpiCard
          label="Verification Required"
          value={String(counts.verification_required)}
          sub={`${counts.pending_review} pending review`}
          icon={ShieldAlert}
          tone={counts.verification_required > 0 ? 'red' : 'emerald'}
        />
        <KpiCard
          label="Approved Invoices"
          value={String(counts.approved)}
          sub={`${counts.exceptions_approved} approved exception(s)`}
          icon={CheckCircle2}
          tone="emerald"
        />
        <KpiCard
          label="Hindsight Memories"
          value={`${counts.retain_success}/${counts.retain_total}`}
          sub={`${counts.recall_success} recall(s) executed`}
          icon={BrainCircuit}
          tone="teal"
        />
      </div>

      {/* Per-Currency Totals (Strictly Never Combined) */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Totals by Currency (Separated — Never Combined)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Each currency is aggregated independently to prevent cross-currency distortion.
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateUpload}
            className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
          >
            Upload New Invoice
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {currency_totals.length === 0 ? (
          <p className="mt-4 text-xs text-slate-500">No invoices recorded yet.</p>
        ) : (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {currency_totals.map((ct) => (
              <div
                key={ct.currency}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                    {ct.currency}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {ct.invoice_count} invoice(s)
                  </span>
                </div>
                <dl className="mt-3 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-slate-600 dark:text-slate-400">Approved</dt>
                    <dd className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatMoney(ct.approved_total, ct.currency)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-600 dark:text-slate-400">Pending / Review</dt>
                    <dd className="font-mono font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                      {formatMoney(ct.pending_total, ct.currency)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-600 dark:text-slate-400">Rejected</dt>
                    <dd className="font-mono font-semibold tabular-nums text-red-700 dark:text-red-400">
                      {formatMoney(ct.rejected_total, ct.currency)}
                    </dd>
                  </div>
                </dl>
                <div className="mt-3 h-36 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={[
                        {
                          name: ct.currency,
                          Approved: ct.approved_total,
                          Pending: ct.pending_total,
                          Rejected: ct.rejected_total,
                        },
                      ]}
                      margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.4} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 10 }} width={52} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar dataKey="Approved" fill="#059669" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="Pending" fill="#d97706" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="Rejected" fill="#dc2626" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Status Breakdown Chart (Currency-agnostic counts) */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 vm-fade-in">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 pb-3 border-b border-slate-200 dark:border-slate-800">
          Invoice Workflow Status Breakdown (Count)
        </h2>
        <div className="mt-4 h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={[
                { status: 'Approved', count: counts.approved },
                { status: 'Pending', count: counts.pending_review },
                { status: 'Verify Req.', count: counts.verification_required },
                { status: 'More Info', count: counts.more_info_required },
                { status: 'Rejected', count: counts.rejected },
              ]}
              margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.4} />
              <XAxis dataKey="status" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={32} />
              <Tooltip />
              <Bar dataKey="count" fill="#0f766e" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Recent Invoices */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 pb-3 border-b border-slate-200 dark:border-slate-800">
          Recent Invoices
        </h2>
        {recent_invoices.length === 0 ? (
          <p className="mt-4 text-xs text-slate-500">No invoices uploaded or seeded yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-3 py-2 font-semibold">Invoice #</th>
                  <th className="px-3 py-2 font-semibold">Supplier</th>
                  <th className="px-3 py-2 font-semibold">Date</th>
                  <th className="px-3 py-2 font-semibold text-right">Amount</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {recent_invoices.map((inv) => (
                  <tr
                    key={inv.id}
                    onClick={() => onOpenInvoice(inv.id)}
                    className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <td className="px-3 py-2.5 font-mono font-medium text-slate-900 dark:text-slate-100">
                      {inv.invoice_number || `#${inv.id}`}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">
                      {inv.supplier_name || 'Unknown'}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-slate-600 dark:text-slate-400">
                      {inv.invoice_date || '—'}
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

function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  tone,
}: {
  label: string
  value: string
  sub: string
  icon: typeof Clock
  tone: 'slate' | 'red' | 'emerald' | 'teal'
}) {
  const accent =
    tone === 'red'
      ? 'text-red-700 dark:text-red-400'
      : tone === 'emerald'
        ? 'text-emerald-700 dark:text-emerald-400'
        : tone === 'teal'
          ? 'text-teal-700 dark:text-teal-400'
          : 'text-slate-900 dark:text-slate-100'

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</span>
        <Icon className={`h-4 w-4 ${accent}`} />
      </div>
      <div className={`mt-1.5 text-2xl font-semibold tabular-nums ${accent}`}>{value}</div>
      <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{sub}</div>
    </div>
  )
}
