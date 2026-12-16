import { useCallback, useEffect, useState } from 'react'
import { Building2, CheckCircle2, RefreshCw, Search, ShieldCheck } from 'lucide-react'
import { StatePlaceholder } from '../components/StatePlaceholder'
import { StatusBadge } from '../components/StatusBadge'
import {
  getSupplierDetail,
  listSuppliers,
  recordVerifiedSupplierChange,
  retryMemoryRetain,
} from '../services/api'
import { SupplierDetailResponse, SupplierSummary } from '../types/api'
import { formatMoney } from '../utils/formatters'

interface SuppliersPageProps {
  onOpenInvoice: (invoiceId: number) => void
}

export function SuppliersPage({ onOpenInvoice }: SuppliersPageProps) {
  const [suppliers, setSuppliers] = useState<SupplierSummary[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [detail, setDetail] = useState<SupplierDetailResponse | null>(null)
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // Verified supplier change form
  const [changeField, setChangeField] = useState<'verified_terms' | 'verified_currency' | 'verified_bank'>(
    'verified_terms',
  )
  const [changeValue, setChangeValue] = useState('')
  const [verificationMethod, setVerificationMethod] = useState('Confirmed via supplier finance email')
  const [changeNotice, setChangeNotice] = useState<string | null>(null)
  const [submittingChange, setSubmittingChange] = useState(false)

  const loadSuppliers = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const list = await listSuppliers()
      setSuppliers(list)
      if (list.length > 0 && selectedId === null) {
        setSelectedId(list[0].id)
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load suppliers.')
    } finally {
      setLoading(false)
    }
  }, [selectedId])

  const loadDetail = useCallback(async (id: number) => {
    setLoadingDetail(true)
    try {
      const d = await getSupplierDetail(id)
      setDetail(d)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load supplier profile.')
    } finally {
      setLoadingDetail(false)
    }
  }, [])

  useEffect(() => {
    void loadSuppliers()
  }, [loadSuppliers])

  useEffect(() => {
    if (selectedId !== null) {
      void loadDetail(selectedId)
    }
  }, [selectedId, loadDetail])

  const handleVerifiedChange = async () => {
    if (selectedId === null || !changeValue.trim() || !verificationMethod.trim()) return
    setSubmittingChange(true)
    setChangeNotice(null)
    setErrorMsg(null)
    try {
      const res = await recordVerifiedSupplierChange(selectedId, {
        field_name: changeField,
        new_value: changeValue.trim(),
        verification_method: verificationMethod.trim(),
      })
      setChangeValue('')
      setChangeNotice(
        `Updated ${changeField} from "${res.old_value ?? 'None'}" to "${res.new_value}". Hindsight retain: ${res.retain_status}.`,
      )
      await loadSuppliers()
      await loadDetail(selectedId)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to record verified supplier change.')
    } finally {
      setSubmittingChange(false)
    }
  }

  const handleRetryOp = async (opId: number) => {
    await retryMemoryRetain(opId)
    if (selectedId !== null) {
      await loadDetail(selectedId)
    }
  }

  if (loading) {
    return (
      <StatePlaceholder
        state="loading"
        title="Loading suppliers from SQLite..."
        message="Fetching verified supplier records and baseline metrics."
      />
    )
  }

  if (errorMsg && suppliers.length === 0) {
    return (
      <StatePlaceholder
        state="error"
        title="Could not load suppliers"
        message={errorMsg}
        onAction={() => void loadSuppliers()}
        actionLabel="Retry"
      />
    )
  }

  if (suppliers.length === 0) {
    return (
      <StatePlaceholder
        state="empty"
        title="No suppliers recorded yet"
        message="Upload and review an invoice or run backend/seed_demo.py to populate baseline suppliers."
        onAction={() => void loadSuppliers()}
        actionLabel="Refresh"
      />
    )
  }

  const filtered = suppliers.filter(
    (s) =>
      s.name.toLowerCase().includes(query.toLowerCase()) ||
      (s.verified_terms ?? '').toLowerCase().includes(query.toLowerCase()),
  )

  return (
    <div className="space-y-5">
      {errorMsg && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
          {errorMsg}
        </div>
      )}

      {/* Supplier Directory */}
      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Supplier Directory ({suppliers.length})</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Exact baselines from SQLite paired with isolated Vectorize Hindsight memory banks.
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
                <th className="px-3 py-2.5 font-semibold">Verified Terms</th>
                <th className="px-3 py-2.5 font-semibold text-right">Median Amount</th>
                <th className="px-3 py-2.5 font-semibold">Frequency</th>
                <th className="px-3 py-2.5 font-semibold">Verified Bank</th>
                <th className="px-3 py-2.5 font-semibold text-right">Approved / Exc.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((sup) => {
                const isSelected = sup.id === selectedId
                return (
                  <tr
                    key={sup.id}
                    onClick={() => setSelectedId(sup.id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="px-3 py-3 font-medium text-slate-900">{sup.name}</td>
                    <td className="px-3 py-3 text-slate-700">{sup.verified_terms || 'Unverified'}</td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-900">
                      {sup.typical_median_amount !== null
                        ? formatMoney(sup.typical_median_amount, sup.verified_currency || 'INR')
                        : '—'}
                    </td>
                    <td className="px-3 py-3 text-slate-700">{sup.billing_frequency}</td>
                    <td className="px-3 py-3 font-mono text-slate-700">
                      {sup.verified_bank_last4 ? `•••• ${sup.verified_bank_last4}` : 'Unverified'}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-slate-700">
                      {sup.approved_count} / {sup.exceptions_count}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Selected Supplier Profile */}
      {loadingDetail ? (
        <StatePlaceholder
          state="loading"
          title="Recalling supplier profile from Hindsight..."
          message="Loading SQLite invoice history and live Hindsight facts."
        />
      ) : (
        detail && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <section className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                    <Building2 className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{detail.supplier.name}</h3>
                    <div className="font-mono text-[11px] text-slate-500">
                      Bank: {detail.supplier.hindsight_bank_id}
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                  <ShieldCheck className="h-3 w-3" />
                  Isolated Bank
                </span>
              </div>

              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded bg-slate-50 p-2.5 border border-slate-200">
                  <dt className="text-slate-500">Verified Terms</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {detail.supplier.verified_terms || 'None yet'}
                  </dd>
                </div>
                <div className="rounded bg-slate-50 p-2.5 border border-slate-200">
                  <dt className="text-slate-500">Masked Bank Account</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-slate-900">
                    {detail.supplier.verified_bank_last4
                      ? `•••• ${detail.supplier.verified_bank_last4}`
                      : 'None yet'}
                  </dd>
                </div>
                <div className="col-span-2 rounded bg-slate-50 p-2.5 border border-slate-200">
                  <dt className="text-slate-500">Trusted Contact</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {detail.supplier.trusted_contact || 'Not recorded'}
                  </dd>
                </div>
              </dl>

              {/* Verified Change Form (Scenario E) */}
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                <div className="text-xs font-semibold text-slate-900">
                  Record Verified Supplier Change (Keeps Old History)
                </div>
                {changeNotice && (
                  <div className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] text-emerald-800">
                    {changeNotice}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={changeField}
                    onChange={(e) =>
                      setChangeField(
                        e.target.value as 'verified_terms' | 'verified_currency' | 'verified_bank',
                      )
                    }
                    className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  >
                    <option value="verified_terms">Payment Terms</option>
                    <option value="verified_currency">Currency</option>
                    <option value="verified_bank">Bank Account</option>
                  </select>
                  <input
                    type="text"
                    value={changeValue}
                    onChange={(e) => setChangeValue(e.target.value)}
                    placeholder={
                      changeField === 'verified_terms'
                        ? 'e.g. Net 15'
                        : changeField === 'verified_currency'
                          ? 'e.g. USD'
                          : 'New account number'
                    }
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <input
                  type="text"
                  value={verificationMethod}
                  onChange={(e) => setVerificationMethod(e.target.value)}
                  placeholder="Verification method (e.g. Callback with finance contact)"
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={submittingChange || !changeValue.trim()}
                  onClick={() => void handleVerifiedChange()}
                  className="rounded-md bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  {submittingChange ? 'Retaining...' : 'Save & Retain Verified Change'}
                </button>
              </div>

              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600 mb-2">
                  Invoices ({detail.invoices.length})
                </h4>
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {detail.invoices.map((inv) => (
                    <button
                      key={inv.id}
                      type="button"
                      onClick={() => onOpenInvoice(inv.id)}
                      className="w-full text-left flex items-center justify-between rounded-md border border-slate-200 px-3 py-2 text-xs hover:bg-slate-50"
                    >
                      <div>
                        <div className="font-mono font-medium text-slate-900">
                          {inv.invoice_number || `Invoice #${inv.id}`}
                        </div>
                        <div className="text-[11px] text-slate-500">{inv.invoice_date || 'No date'}</div>
                        {inv.exception_reason && (
                          <div className="mt-0.5 text-[11px] text-amber-800">{inv.exception_reason}</div>
                        )}
                      </div>
                      <div className="text-right">
                        <div className="font-mono font-semibold tabular-nums text-slate-900">
                          {inv.total_amount !== null
                            ? formatMoney(inv.total_amount, inv.currency || 'INR')
                            : 'Missing'}
                        </div>
                        <div className="mt-1">
                          <StatusBadge status={inv.status} />
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <section className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5 space-y-5">
              <div>
                <div className="pb-3 border-b border-slate-200">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Recalled Facts from Hindsight ({detail.recalled_facts.length})
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Retrieved live via <span className="font-mono">Hindsight.recall</span> — never imitated with
                    local arrays.
                  </p>
                </div>

                {!detail.recall_succeeded ? (
                  <div className="mt-3 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                    Hindsight recall error: {detail.recall_error}
                  </div>
                ) : detail.recalled_facts.length === 0 ? (
                  <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                    No facts retained in Hindsight yet for this supplier.
                  </div>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {detail.recalled_facts.map((fact, idx) => (
                      <div key={idx} className="rounded-lg border border-slate-200 p-3.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">
                            {fact.metadata?.status || fact.type || 'Hindsight Fact'}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="text-slate-500">
                              {fact.metadata?.date || fact.occurred_start || ''}
                            </span>
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" />
                              Recalled
                            </span>
                          </div>
                        </div>
                        <p className="mt-1.5 text-slate-800 leading-relaxed">{fact.text}</p>
                        {fact.metadata?.source && (
                          <div className="mt-1 text-[11px] text-slate-500">
                            Source: {fact.metadata.source}
                            {fact.metadata.reviewer ? ` • Reviewer: ${fact.metadata.reviewer}` : ''}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600 mb-2">
                  Retain Status History ({detail.memory_operations.length})
                </h4>
                <div className="space-y-2">
                  {detail.memory_operations.map((op) => (
                    <div
                      key={op.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-semibold uppercase">{op.operation}</span> •{' '}
                        <span className="text-slate-600">{op.created_at}</span>
                        {op.error_message && (
                          <div className="text-red-700 mt-0.5">{op.error_message}</div>
                        )}
                      </div>
                      {op.status === 'success' ? (
                        <span className="rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                          Success
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleRetryOp(op.id)}
                          className="inline-flex items-center gap-1 rounded bg-red-700 px-2 py-1 text-[11px] font-medium text-white hover:bg-red-800"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Retry Retain
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>
        )
      )}
    </div>
  )
}
