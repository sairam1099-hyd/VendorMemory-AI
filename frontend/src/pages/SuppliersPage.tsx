import { useState } from 'react'
import { Building2, CheckCircle2, RefreshCw, Search, ShieldCheck } from 'lucide-react'
import { StatePlaceholder } from '../components/StatePlaceholder'
import { StatusBadge } from '../components/StatusBadge'
import { PreviewUiState, SupplierProfile } from '../types/preview'
import { formatMoney } from '../utils/formatters'
import { SAMPLE_SUPPLIERS } from '../utils/sampleData'

interface SuppliersPageProps {
  uiState: PreviewUiState
  onResetState: () => void
}

export function SuppliersPage({ uiState, onResetState }: SuppliersPageProps) {
  const [query, setQuery] = useState('')
  const [suppliers, setSuppliers] = useState<SupplierProfile[]>(SAMPLE_SUPPLIERS)
  const [selectedId, setSelectedId] = useState<string>(SAMPLE_SUPPLIERS[0].id)

  if (uiState === 'loading') {
    return (
      <StatePlaceholder
        state="loading"
        title="Loading supplier directory and Hindsight fact ledger..."
        message="Fetching SQLite supplier profiles and verifying recalled Hindsight memory status."
      />
    )
  }

  if (uiState === 'empty') {
    return (
      <StatePlaceholder
        state="empty"
        title="No suppliers recorded yet"
        message="Upload and approve your first invoice, or run the demo seed script to populate sample suppliers."
        onAction={onResetState}
        actionLabel="Load Sample Suppliers"
      />
    )
  }

  if (uiState === 'error') {
    return (
      <StatePlaceholder
        state="error"
        title="Could not verify supplier memory facts"
        message="SQLite supplier records loaded, but Hindsight recall failed for one or more supplier banks."
        onAction={onResetState}
        actionLabel="Retry Sync"
      />
    )
  }

  const filtered = suppliers.filter(
    (s) =>
      s.name.toLowerCase().includes(query.toLowerCase()) ||
      s.usualTerms.toLowerCase().includes(query.toLowerCase()),
  )
  const selected = filtered.find((s) => s.id === selectedId) ?? filtered[0] ?? suppliers[0]

  const handleRetryFact = (supplierId: string, factId: string) => {
    setSuppliers((prev) =>
      prev.map((sup) =>
        sup.id !== supplierId
          ? sup
          : {
              ...sup,
              rememberedFacts: sup.rememberedFacts.map((f) =>
                f.id === factId ? { ...f, status: 'Recalled' } : f,
              ),
            },
      ),
    )
  }

  return (
    <div className="space-y-5">
      {/* Directory Table */}
      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Supplier Directory</h2>
              <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                Sample Data
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Verified supplier baselines from SQLite paired with isolated Hindsight memory banks.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search supplier or terms..."
              className="w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600"
            />
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Supplier</th>
                <th className="px-3 py-2.5 font-semibold">Usual Terms</th>
                <th className="px-3 py-2.5 font-semibold text-right">Median Amount</th>
                <th className="px-3 py-2.5 font-semibold">Frequency</th>
                <th className="px-3 py-2.5 font-semibold">Verified Bank</th>
                <th className="px-3 py-2.5 font-semibold text-right">Approved / Exc.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((sup) => {
                const isSelected = sup.id === selected.id
                return (
                  <tr
                    key={sup.id}
                    onClick={() => setSelectedId(sup.id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="px-3 py-3 font-medium text-slate-900">{sup.name}</td>
                    <td className="px-3 py-3 text-slate-700">{sup.usualTerms}</td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-900">
                      {formatMoney(sup.typicalMedianAmount, sup.currency)}
                    </td>
                    <td className="px-3 py-3 text-slate-700">{sup.billingFrequency}</td>
                    <td className="px-3 py-3 font-mono text-slate-700">{sup.maskedBank}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-slate-700">
                      {sup.approvedCount} / {sup.exceptionsCount}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Selected Supplier Profile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                <Building2 className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">{selected.name}</h3>
                <div className="font-mono text-[11px] text-slate-500">Bank ID: {selected.bankId}</div>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
              <ShieldCheck className="h-3 w-3" />
              Verified
            </span>
          </div>

          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded bg-slate-50 p-2.5 border border-slate-200">
              <dt className="text-slate-500">Usual Terms</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">{selected.usualTerms}</dd>
            </div>
            <div className="rounded bg-slate-50 p-2.5 border border-slate-200">
              <dt className="text-slate-500">Masked Bank Account</dt>
              <dd className="mt-0.5 font-mono font-semibold text-slate-900">{selected.maskedBank}</dd>
            </div>
            <div className="col-span-2 rounded bg-slate-50 p-2.5 border border-slate-200">
              <dt className="text-slate-500">Trusted Verification Contact</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{selected.trustedContact}</dd>
            </div>
          </dl>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600 mb-2">Recent Invoices</h4>
            <div className="space-y-2">
              {selected.recentInvoices.map((inv) => (
                <div
                  key={inv.invoiceNumber}
                  className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-mono font-medium text-slate-900">{inv.invoiceNumber}</div>
                    <div className="text-[11px] text-slate-500">{inv.date}</div>
                    {inv.note && <div className="mt-0.5 text-[11px] text-amber-800">{inv.note}</div>}
                  </div>
                  <div className="text-right">
                    <div className="font-mono font-semibold tabular-nums text-slate-900">
                      {formatMoney(inv.amount, inv.currency)}
                    </div>
                    <div className="mt-1">
                      <StatusBadge status={inv.status} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5">
          <div className="pb-3 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Remembered Facts Ledger (Hindsight)</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Every retained fact tracks its source, verification date, and recall status. Old facts remain preserved.
            </p>
          </div>
          <div className="mt-4 space-y-3">
            {selected.rememberedFacts.map((fact) => (
              <div key={fact.id} className="rounded-lg border border-slate-200 p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">{fact.factType}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500">{fact.date}</span>
                    {fact.status === 'Recalled' && (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" />
                        Recalled
                      </span>
                    )}
                    {fact.status === 'Superseded' && (
                      <span className="rounded bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        Superseded (History Kept)
                      </span>
                    )}
                    {fact.status === 'Failed - Retry' && (
                      <button
                        type="button"
                        onClick={() => handleRetryFact(selected.id, fact.id)}
                        className="inline-flex items-center gap-1 rounded bg-red-50 border border-red-200 px-2 py-0.5 text-[11px] font-medium text-red-700 hover:bg-red-100"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Failed — Retry Retain
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-1.5 text-slate-800 leading-relaxed">{fact.summary}</p>
                <div className="mt-1.5 text-[11px] text-slate-500">Source: {fact.source}</div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
