import { useState } from 'react'
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, CheckCircle2, RefreshCw } from 'lucide-react'
import { StatePlaceholder } from '../components/StatePlaceholder'
import { MemoryEvent, PreviewUiState } from '../types/preview'
import { SAMPLE_MEMORY_EVENTS } from '../utils/sampleData'

interface MemoryCenterPageProps {
  uiState: PreviewUiState
  onResetState: () => void
}

export function MemoryCenterPage({ uiState, onResetState }: MemoryCenterPageProps) {
  const [events, setEvents] = useState<MemoryEvent[]>(SAMPLE_MEMORY_EVENTS)
  const [filterOp, setFilterOp] = useState<'All' | 'Retain' | 'Recall'>('All')

  if (uiState === 'loading') {
    return (
      <StatePlaceholder
        state="loading"
        title="Loading Hindsight Memory Center timeline..."
        message="Retrieving recent Retain and Recall operations across supplier banks."
      />
    )
  }

  if (uiState === 'empty') {
    return (
      <StatePlaceholder
        state="empty"
        title="No memory events recorded yet"
        message="Review and approve an invoice or toggle Memory ON during analysis to view Retain and Recall events here."
        onAction={onResetState}
        actionLabel="Load Sample Memory Events"
      />
    )
  }

  if (uiState === 'error') {
    return (
      <StatePlaceholder
        state="error"
        title="Unable to reach Hindsight Cloud API"
        message="Failed to query Hindsight bank health. Check HINDSIGHT_API_KEY and retry."
        onAction={onResetState}
        actionLabel="Retry Connection"
      />
    )
  }

  const visibleEvents = events.filter((e) => (filterOp === 'All' ? true : e.operation === filterOp))
  const retainedCount = events.filter((e) => e.operation === 'Retain' && e.status === 'Success').length
  const recalledCount = events.filter((e) => e.operation === 'Recall' && e.status === 'Success').length
  const failedCount = events.filter((e) => e.status === 'Failed').length

  const handleRetryEvent = (id: string) => {
    setEvents((prev) =>
      prev.map((evt) =>
        evt.id === id ? { ...evt, status: 'Success', errorMessage: undefined } : evt,
      ),
    )
  }

  return (
    <div className="space-y-5">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard label="Retained Facts (Sample)" value={String(retainedCount)} tone="emerald" />
        <SummaryCard label="Recalls Executed (Sample)" value={String(recalledCount)} tone="sky" />
        <SummaryCard label="Isolated Supplier Banks" value="3" tone="slate" />
        <SummaryCard
          label="Failed Retains (Action Needed)"
          value={String(failedCount)}
          tone={failedCount > 0 ? 'red' : 'emerald'}
        />
      </div>

      {/* Filter Bar */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Hindsight Retain & Recall Timeline</h2>
            <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
              Sample Data
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Each entry strictly separates New Data, Recalled Memory, AI Explanation, and Human Outcome.
          </p>
        </div>
        <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5">
          {(['All', 'Retain', 'Recall'] as const).map((op) => (
            <button
              key={op}
              type="button"
              onClick={() => setFilterOp(op)}
              className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                filterOp === op ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {op}
            </button>
          ))}
        </div>
      </section>

      {/* Timeline Cards */}
      <div className="space-y-4">
        {visibleEvents.map((evt) => (
          <article key={evt.id} className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <span
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold ${
                    evt.operation === 'Retain'
                      ? 'bg-teal-50 text-teal-800 border border-teal-200'
                      : 'bg-sky-50 text-sky-800 border border-sky-200'
                  }`}
                >
                  {evt.operation === 'Retain' ? (
                    <ArrowUpFromLine className="h-3.5 w-3.5" />
                  ) : (
                    <ArrowDownToLine className="h-3.5 w-3.5" />
                  )}
                  {evt.operation}
                </span>
                <span className="text-sm font-semibold text-slate-900">{evt.supplierName}</span>
                <span className="font-mono text-[11px] text-slate-500">{evt.bankId}</span>
              </div>

              <div className="flex items-center gap-2.5 text-xs">
                <span className="font-mono text-slate-500 tabular-nums">{evt.timestamp}</span>
                {evt.status === 'Success' ? (
                  <span className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                    <CheckCircle2 className="h-3 w-3" />
                    Success
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleRetryEvent(evt.id)}
                    className="inline-flex items-center gap-1 rounded bg-red-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-red-800"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry Retain
                  </button>
                )}
              </div>
            </div>

            {evt.errorMessage && (
              <div className="mt-3 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{evt.errorMessage}</span>
              </div>
            )}

            {/* Strict 4-Zone Separation */}
            <div className="mt-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              <ZoneCard title="1. New Data" body={evt.newData} tone="slate" />
              <ZoneCard title="2. Recalled Memory" body={evt.recalledMemory} tone="sky" />
              <ZoneCard title="3. AI Explanation" body={evt.aiExplanation} tone="teal" />
              <ZoneCard title="4. Human Outcome" body={evt.humanOutcome} tone="emerald" />
            </div>
          </article>
        ))}
      </div>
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
  tone: 'emerald' | 'sky' | 'slate' | 'red'
}) {
  const valueStyle =
    tone === 'emerald'
      ? 'text-emerald-700'
      : tone === 'sky'
        ? 'text-sky-700'
        : tone === 'red'
          ? 'text-red-700'
          : 'text-slate-900'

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
      <p className="mt-1.5 text-xs leading-relaxed text-slate-800">{body}</p>
    </div>
  )
}
