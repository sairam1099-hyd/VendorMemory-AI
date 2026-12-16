import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, CheckCircle2, RefreshCw } from 'lucide-react'
import { StatePlaceholder } from '../components/StatePlaceholder'
import { getMemoryLogs, retryMemoryRetain } from '../services/api'
import { MemoryLogItem, MemoryLogsResponse } from '../types/api'

export function MemoryCenterPage() {
  const [data, setData] = useState<MemoryLogsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [filterOp, setFilterOp] = useState<'All' | 'retain' | 'recall'>('All')
  const [retryingId, setRetryingId] = useState<number | null>(null)

  const loadLogs = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const resp = await getMemoryLogs()
      setData(resp)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load memory logs.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadLogs()
  }, [loadLogs])

  const handleRetry = async (operationId: number) => {
    setRetryingId(operationId)
    try {
      await retryMemoryRetain(operationId)
      await loadLogs()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Retry failed.')
    } finally {
      setRetryingId(null)
    }
  }

  if (loading) {
    return (
      <StatePlaceholder
        state="loading"
        title="Loading Hindsight Memory Center logs..."
        message="Retrieving Retain and Recall operations from SQLite."
      />
    )
  }

  if (errorMsg && !data) {
    return (
      <StatePlaceholder
        state="error"
        title="Could not load Memory Center"
        message={errorMsg}
        onAction={() => void loadLogs()}
        actionLabel="Retry"
      />
    )
  }

  const events = data?.events ?? []
  const counts = data?.counts ?? { retained_success: 0, recall_success: 0, failed_count: 0 }
  const visibleEvents: MemoryLogItem[] = events.filter((e) =>
    filterOp === 'All' ? true : e.operation === filterOp,
  )

  return (
    <div className="space-y-5">
      {errorMsg && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
          {errorMsg}
        </div>
      )}

      {/* Real Counts */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <SummaryCard label="Retained Facts (Success)" value={String(counts.retained_success)} tone="emerald" />
        <SummaryCard label="Recalls Executed (Success)" value={String(counts.recall_success)} tone="sky" />
        <SummaryCard
          label="Failed Operations"
          value={String(counts.failed_count)}
          tone={counts.failed_count > 0 ? 'red' : 'emerald'}
        />
      </div>

      {/* Filter Bar */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Hindsight Retain & Recall Timeline</h2>
          <p className="text-xs text-slate-500">
            Strictly separates New Data, Recalled Memory, AI Explanation, and Human Outcome.
          </p>
        </div>
        <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5">
          {(['All', 'retain', 'recall'] as const).map((op) => (
            <button
              key={op}
              type="button"
              onClick={() => setFilterOp(op)}
              className={`rounded px-3 py-1 text-xs font-medium capitalize transition-colors ${
                filterOp === op ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {op}
            </button>
          ))}
        </div>
      </section>

      {visibleEvents.length === 0 ? (
        <StatePlaceholder
          state="empty"
          title="No memory events recorded yet"
          message="Upload and analyze an invoice or run backend/seed_demo.py to populate Hindsight Retain and Recall events."
          onAction={() => void loadLogs()}
          actionLabel="Refresh Timeline"
        />
      ) : (
        <div className="space-y-4">
          {visibleEvents.map((evt) => (
            <article key={evt.id} className="rounded-lg border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold uppercase ${
                      evt.operation === 'retain'
                        ? 'bg-teal-50 text-teal-800 border border-teal-200'
                        : 'bg-sky-50 text-sky-800 border border-sky-200'
                    }`}
                  >
                    {evt.operation === 'retain' ? (
                      <ArrowUpFromLine className="h-3.5 w-3.5" />
                    ) : (
                      <ArrowDownToLine className="h-3.5 w-3.5" />
                    )}
                    {evt.operation}
                  </span>
                  <span className="text-sm font-semibold text-slate-900">
                    {evt.supplier_name || 'Unknown Supplier'}
                  </span>
                  {evt.invoice_number && (
                    <span className="font-mono text-xs text-slate-600">{evt.invoice_number}</span>
                  )}
                  <span className="font-mono text-[11px] text-slate-500">{evt.bank_id}</span>
                </div>

                <div className="flex items-center gap-2.5 text-xs">
                  <span className="font-mono text-slate-500 tabular-nums">{evt.created_at}</span>
                  {evt.status === 'success' ? (
                    <span className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                      <CheckCircle2 className="h-3 w-3" />
                      Success
                    </span>
                  ) : evt.operation === 'retain' ? (
                    <button
                      type="button"
                      disabled={retryingId === evt.id}
                      onClick={() => void handleRetry(evt.id)}
                      className="inline-flex items-center gap-1 rounded bg-red-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-red-800 disabled:opacity-50"
                    >
                      <RefreshCw className="h-3 w-3" />
                      {retryingId === evt.id ? 'Retrying...' : 'Retry Retain'}
                    </button>
                  ) : (
                    <span className="rounded bg-red-50 border border-red-200 px-2 py-0.5 text-[11px] font-medium text-red-700">
                      Failed
                    </span>
                  )}
                </div>
              </div>

              {evt.error_message && (
                <div className="mt-3 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{evt.error_message}</span>
                </div>
              )}

              <div className="mt-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                <ZoneCard title="1. New Data" body={evt.payload_summary || '—'} tone="slate" />
                <ZoneCard title="2. Recalled Memory" body={evt.recalled_summary || '—'} tone="sky" />
                <ZoneCard title="3. AI Explanation" body={evt.ai_explanation || '—'} tone="teal" />
                <ZoneCard title="4. Human Outcome" body={evt.human_outcome || '—'} tone="emerald" />
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}

function SummaryCard({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone: 'emerald' | 'sky' | 'red'
}) {
  const valueStyle =
    tone === 'emerald' ? 'text-emerald-700' : tone === 'sky' ? 'text-sky-700' : 'text-red-700'

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`mt-1 text-2xl font-semibold tabular-nums ${valueStyle}`}>{value}</div>
    </div>
  )
}

function ZoneCard({
  title,
  body,
  tone,
}: {
  title: string
  body: string
  tone: 'slate' | 'sky' | 'teal' | 'emerald'
}) {
  const styles = {
    slate: 'border-slate-200 bg-slate-50',
    sky: 'border-sky-200 bg-sky-50/50',
    teal: 'border-teal-200 bg-teal-50/50',
    emerald: 'border-emerald-200 bg-emerald-50/50',
  }

  return (
    <div className={`rounded-md border p-3 ${styles[tone]}`}>
      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-700">{title}</div>
      <p className="mt-1.5 text-xs leading-relaxed text-slate-800 break-words">{body}</p>
    </div>
  )
}
