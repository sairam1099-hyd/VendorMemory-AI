import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  RefreshCw,
  Sparkles,
} from 'lucide-react'
import { StatePlaceholder } from '../components/StatePlaceholder'
import { getMemoryLogs, listSuppliers, reflectOnSupplier, retryMemoryRetain } from '../services/api'
import { MemoryLogItem, MemoryLogsResponse, ReflectResponse, SupplierSummary } from '../types/api'

export function MemoryCenterPage() {
  const [data, setData] = useState<MemoryLogsResponse | null>(null)
  const [suppliers, setSuppliers] = useState<SupplierSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [filterOp, setFilterOp] = useState<'All' | 'retain' | 'recall' | 'reflect'>('All')
  const [retryingId, setRetryingId] = useState<number | null>(null)

  // Hindsight Reflect state (P1)
  const [reflectSupplierId, setReflectSupplierId] = useState<number | ''>('')
  const [reflectQuery, setReflectQuery] = useState(
    'Summarize verified baseline terms, payment patterns, and approved or rejected exceptions.',
  )
  const [reflecting, setReflecting] = useState(false)
  const [reflectResult, setReflectResult] = useState<ReflectResponse | null>(null)

  const loadAll = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const [logsResp, supList] = await Promise.all([getMemoryLogs(), listSuppliers()])
      setData(logsResp)
      setSuppliers(supList)
      if (supList.length > 0 && reflectSupplierId === '') {
        setReflectSupplierId(supList[0].id)
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load memory logs.')
    } finally {
      setLoading(false)
    }
  }, [reflectSupplierId])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const handleRetry = async (operationId: number) => {
    setRetryingId(operationId)
    try {
      await retryMemoryRetain(operationId)
      await loadAll()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Retry failed.')
    } finally {
      setRetryingId(null)
    }
  }

  const handleReflect = async () => {
    if (reflectSupplierId === '' || !reflectQuery.trim()) return
    setReflecting(true)
    setErrorMsg(null)
    try {
      const res = await reflectOnSupplier(Number(reflectSupplierId), reflectQuery.trim())
      setReflectResult(res)
      await loadAll()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Hindsight Reflect failed.')
    } finally {
      setReflecting(false)
    }
  }

  if (loading) {
    return (
      <StatePlaceholder
        state="loading"
        title="Loading Hindsight Memory Center logs..."
        message="Retrieving Retain, Recall, and Reflect operations from SQLite."
      />
    )
  }

  if (errorMsg && !data) {
    return (
      <StatePlaceholder
        state="error"
        title="Could not load Memory Center"
        message={errorMsg}
        onAction={() => void loadAll()}
        actionLabel="Retry"
      />
    )
  }

  const events = data?.events ?? []
  const counts = data?.counts ?? { retained_success: 0, recall_success: 0, reflect_success: 0, failed_count: 0 }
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
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard label="Retained Facts" value={String(counts.retained_success)} tone="emerald" />
        <SummaryCard label="Recalls Executed" value={String(counts.recall_success)} tone="sky" />
        <SummaryCard label="Reflections Run" value={String(counts.reflect_success ?? 0)} tone="teal" />
        <SummaryCard
          label="Failed Operations"
          value={String(counts.failed_count)}
          tone={counts.failed_count > 0 ? 'red' : 'emerald'}
        />
      </div>

      {/* Hindsight Reflect Panel (P1) */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Hindsight Reflect (Synthesize Supplier Memory)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Ask Vectorize Hindsight <span className="font-mono">reflect</span> to synthesize verified rules and
            exceptions inside one supplier&apos;s isolated memory bank.
          </p>
        </div>

        <div className="flex flex-col md:flex-row gap-2">
          <select
            value={reflectSupplierId}
            onChange={(e) => setReflectSupplierId(e.target.value ? Number(e.target.value) : '')}
            className="md:w-56 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
          >
            <option value="">Select supplier...</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={reflectQuery}
            onChange={(e) => setReflectQuery(e.target.value)}
            className="flex-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
          />
          <button
            type="button"
            disabled={reflecting || reflectSupplierId === '' || !reflectQuery.trim()}
            onClick={() => void handleReflect()}
            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {reflecting ? 'Reflecting...' : 'Run Hindsight Reflect'}
          </button>
        </div>

        {reflectResult && (
          <div className="rounded-md border border-teal-200 dark:border-teal-800 bg-teal-50/50 dark:bg-teal-950/40 p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2 font-semibold text-teal-900 dark:text-teal-200">
              <span>Reflection for {reflectResult.supplier_name}</span>
              <span className="font-mono text-[11px]">{reflectResult.bank_id}</span>
            </div>
            <p className="mt-1.5 whitespace-pre-wrap text-slate-800 dark:text-slate-200 leading-relaxed">
              {reflectResult.succeeded ? reflectResult.reflection : reflectResult.error_message}
            </p>
          </div>
        )}
      </section>

      {/* Filter Bar */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Hindsight Retain, Recall & Reflect Timeline
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Strictly separates New Data, Recalled Memory, AI Explanation, and Human Outcome.
          </p>
        </div>
        <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5">
          {(['All', 'retain', 'recall', 'reflect'] as const).map((op) => (
            <button
              key={op}
              type="button"
              onClick={() => setFilterOp(op)}
              className={`rounded px-3 py-1 text-xs font-medium capitalize transition-colors ${
                filterOp === op
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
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
          message="Upload and analyze an invoice or run backend/seed_demo.py to populate Hindsight events."
          onAction={() => void loadAll()}
          actionLabel="Refresh Timeline"
        />
      ) : (
        <div className="space-y-4">
          {visibleEvents.map((evt) => (
            <article
              key={evt.id}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold uppercase ${
                      evt.operation === 'retain'
                        ? 'bg-teal-50 text-teal-800 border border-teal-200'
                        : evt.operation === 'reflect'
                          ? 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                          : 'bg-sky-50 text-sky-800 border border-sky-200'
                    }`}
                  >
                    {evt.operation === 'retain' ? (
                      <ArrowUpFromLine className="h-3.5 w-3.5" />
                    ) : evt.operation === 'reflect' ? (
                      <Sparkles className="h-3.5 w-3.5" />
                    ) : (
                      <ArrowDownToLine className="h-3.5 w-3.5" />
                    )}
                    {evt.operation}
                  </span>
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {evt.supplier_name || 'Unknown Supplier'}
                  </span>
                  {evt.invoice_number && (
                    <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
                      {evt.invoice_number}
                    </span>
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
  tone: 'emerald' | 'sky' | 'teal' | 'red'
}) {
  const valueStyle =
    tone === 'emerald'
      ? 'text-emerald-700 dark:text-emerald-400'
      : tone === 'sky'
        ? 'text-sky-700 dark:text-sky-400'
        : tone === 'teal'
          ? 'text-teal-700 dark:text-teal-400'
          : 'text-red-700 dark:text-red-400'

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</div>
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
    slate: 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60',
    sky: 'border-sky-200 dark:border-sky-900 bg-sky-50/50 dark:bg-sky-950/30',
    teal: 'border-teal-200 dark:border-teal-900 bg-teal-50/50 dark:bg-teal-950/30',
    emerald: 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/30',
  }

  return (
    <div className={`rounded-md border p-3 ${styles[tone]}`}>
      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
        {title}
      </div>
      <p className="mt-1.5 text-xs leading-relaxed text-slate-800 dark:text-slate-200 break-words">{body}</p>
    </div>
  )
}
