import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileText,
  Loader2,
  Lock,
  Plus,
  Save,
  ShieldAlert,
  Trash2,
  UploadCloud,
} from 'lucide-react'
import { AlertCard } from '../components/AlertCard'
import { MemorySwitch } from '../components/MemorySwitch'
import { StatePlaceholder } from '../components/StatePlaceholder'
import { StatusBadge } from '../components/StatusBadge'
import {
  analyzeInvoice,
  ApiError,
  getInvoicePdfUrl,
  listInvoices,
  submitInvoiceDecision,
  updateInvoice,
  uploadInvoicePdf,
  verifyInvoiceContact,
} from '../services/api'
import { InvoiceAnalysisResponse, InvoiceListItem, LineItem } from '../types/api'
import { formatMoney } from '../utils/formatters'

interface UploadReviewPageProps {
  selectedInvoiceId: number | null
  onSelectInvoiceId: (id: number | null) => void
  ocrAvailable?: boolean
}

export function UploadReviewPage({
  selectedInvoiceId,
  onSelectInvoiceId,
  ocrAvailable = false,
}: UploadReviewPageProps) {
  const [savedInvoices, setSavedInvoices] = useState<InvoiceListItem[]>([])
  const [analysis, setAnalysis] = useState<InvoiceAnalysisResponse | null>(null)
  const [memoryEnabled, setMemoryEnabled] = useState<boolean>(true)
  const [loadingList, setLoadingList] = useState<boolean>(true)
  const [uploading, setUploading] = useState<boolean>(false)
  const [analyzing, setAnalyzing] = useState<boolean>(false)
  const [saving, setSaving] = useState<boolean>(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [duplicateExistingId, setDuplicateExistingId] = useState<number | null>(null)
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null)
  const [dragActive, setDragActive] = useState<boolean>(false)
  const [showTextPreview, setShowTextPreview] = useState<boolean>(true)

  // Editable draft form state synced from analysis.invoice
  const [supplierName, setSupplierName] = useState('')
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [invoiceDate, setInvoiceDate] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [currency, setCurrency] = useState('')
  const [paymentTerms, setPaymentTerms] = useState('')
  const [taxAmount, setTaxAmount] = useState('')
  const [totalAmount, setTotalAmount] = useState('')
  const [bankLast4, setBankLast4] = useState('')
  const [newBankAccount, setNewBankAccount] = useState('')
  const [lineItems, setLineItems] = useState<LineItem[]>([])

  // Review action state
  const [verificationMethod, setVerificationMethod] = useState('Phone call to trusted supplier contact')
  const [verificationNotes, setVerificationNotes] = useState('')
  const [actionMode, setActionMode] = useState<'none' | 'approve-normal' | 'approve-exception' | 'reject'>('none')
  const [decisionReason, setDecisionReason] = useState('')
  const [exceptionChargeType, setExceptionChargeType] = useState('freight')
  const [exceptionMaxAmount, setExceptionMaxAmount] = useState('')

  const syncFormFromAnalysis = useCallback((resp: InvoiceAnalysisResponse) => {
    const inv = resp.invoice
    setSupplierName(inv.supplier_name ?? '')
    setInvoiceNumber(inv.invoice_number ?? '')
    setInvoiceDate(inv.invoice_date ?? '')
    setDueDate(inv.due_date ?? '')
    setCurrency(inv.currency ?? '')
    setPaymentTerms(inv.payment_terms ?? '')
    setTaxAmount(inv.tax_amount === null || inv.tax_amount === undefined ? '' : String(inv.tax_amount))
    setTotalAmount(inv.total_amount === null || inv.total_amount === undefined ? '' : String(inv.total_amount))
    setBankLast4(inv.bank_last4 ?? '')
    setNewBankAccount('')
    setLineItems(inv.line_items ?? [])
    setActionMode('none')
    setDecisionReason('')
  }, [])

  const refreshInvoiceList = useCallback(async () => {
    try {
      const items = await listInvoices()
      setSavedInvoices(items)
      return items
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load invoices from backend.')
      return []
    } finally {
      setLoadingList(false)
    }
  }, [])

  const loadAnalysis = useCallback(
    async (invoiceId: number, useMemory: boolean) => {
      setAnalyzing(true)
      setErrorMsg(null)
      try {
        const resp = await analyzeInvoice(invoiceId, useMemory)
        setAnalysis(resp)
        setMemoryEnabled(resp.memory_enabled)
        syncFormFromAnalysis(resp)
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to run analysis.')
      } finally {
        setAnalyzing(false)
      }
    },
    [syncFormFromAnalysis],
  )

  useEffect(() => {
    void refreshInvoiceList()
  }, [refreshInvoiceList])

  useEffect(() => {
    if (selectedInvoiceId !== null) {
      void loadAnalysis(selectedInvoiceId, memoryEnabled)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedInvoiceId])

  const handleFileUpload = async (file: File) => {
    setUploading(true)
    setErrorMsg(null)
    setDuplicateExistingId(null)
    setNoticeMsg(null)
    try {
      const resp = await uploadInvoicePdf(file)
      setAnalysis(resp)
      setMemoryEnabled(resp.memory_enabled)
      syncFormFromAnalysis(resp)
      onSelectInvoiceId(resp.invoice.id)
      setNoticeMsg(
        `Extracted "${resp.invoice.file_name}" (${resp.extraction_provider ?? 'LLM'}) and compared against Hindsight memory.`,
      )
      await refreshInvoiceList()
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && typeof err.detail === 'object' && err.detail !== null) {
        const d = err.detail as { message?: string; existing_invoice_id?: number }
        setErrorMsg(d.message ?? err.message)
        if (d.existing_invoice_id) {
          setDuplicateExistingId(d.existing_invoice_id)
        }
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Upload failed.')
      }
    } finally {
      setUploading(false)
    }
  }

  const handleMemoryToggle = async (nextEnabled: boolean) => {
    if (!analysis) {
      setMemoryEnabled(nextEnabled)
      return
    }
    setNoticeMsg(null)
    await loadAnalysis(analysis.invoice.id, nextEnabled)
  }

  const handleSaveFields = async () => {
    if (!analysis) return
    setSaving(true)
    setErrorMsg(null)
    setNoticeMsg(null)
    try {
      const resp = await updateInvoice(analysis.invoice.id, {
        supplier_name: supplierName.trim() || null,
        invoice_number: invoiceNumber.trim() || null,
        invoice_date: invoiceDate.trim() || null,
        due_date: dueDate.trim() || null,
        currency: currency.trim() || null,
        payment_terms: paymentTerms.trim() || null,
        tax_amount: taxAmount.trim() === '' ? null : Number(taxAmount),
        total_amount: totalAmount.trim() === '' ? null : Number(totalAmount),
        bank_last4: bankLast4.trim() || null,
        new_bank_account: newBankAccount.trim() || null,
        line_items: lineItems,
      })
      setAnalysis(resp)
      syncFormFromAnalysis(resp)
      setNoticeMsg('Saved corrected fields to SQLite and re-ran comparison checks.')
      await refreshInvoiceList()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save corrections.')
    } finally {
      setSaving(false)
    }
  }

  const handleConfirmSupplierMatch = async (useCandidate: boolean) => {
    if (!analysis?.supplier_candidate) return
    setSaving(true)
    setErrorMsg(null)
    try {
      const resp = await updateInvoice(
        analysis.invoice.id,
        useCandidate
          ? { confirmed_supplier_id: analysis.supplier_candidate.candidate_id }
          : { create_new_supplier: true, supplier_name: supplierName.trim() },
      )
      setAnalysis(resp)
      syncFormFromAnalysis(resp)
      setNoticeMsg(
        useCandidate
          ? `Linked invoice to existing supplier "${analysis.supplier_candidate.candidate_name}".`
          : `Created new supplier "${supplierName.trim()}".`,
      )
      await refreshInvoiceList()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update supplier match.')
    } finally {
      setSaving(false)
    }
  }

  const handleRecordVerification = async () => {
    if (!analysis || !verificationNotes.trim()) return
    setSaving(true)
    setErrorMsg(null)
    setNoticeMsg(null)
    try {
      const resp = await verifyInvoiceContact(
        analysis.invoice.id,
        verificationMethod.trim(),
        verificationNotes.trim(),
      )
      setAnalysis(resp)
      syncFormFromAnalysis(resp)
      setVerificationNotes('')
      setNoticeMsg('Independent verification recorded in SQLite audit log. Approval unlocked.')
      await refreshInvoiceList()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to record verification.')
    } finally {
      setSaving(false)
    }
  }

  const handleDecision = async (
    decision: 'approve' | 'approve_exception' | 'more_info' | 'reject',
  ) => {
    if (!analysis) return
    setSaving(true)
    setErrorMsg(null)
    setNoticeMsg(null)
    try {
      const res = await submitInvoiceDecision(analysis.invoice.id, {
        decision,
        reason: decisionReason.trim() || undefined,
        charge_type: decision === 'approve_exception' ? exceptionChargeType.trim() : undefined,
        max_approved_amount:
          decision === 'approve_exception' ? Number(exceptionMaxAmount) : undefined,
      })
      const refreshed = await analyzeInvoice(analysis.invoice.id, memoryEnabled)
      setAnalysis(refreshed)
      syncFormFromAnalysis(refreshed)
      await refreshInvoiceList()

      if (res.retain_status === 'failed') {
        setErrorMsg(
          `Decision saved as "${res.status}", but Hindsight retain failed: ${res.retain_error ?? 'Unknown error'}. Retry from Memory Center.`,
        )
      } else if (res.retain_status === 'not_retained_unreviewed') {
        setNoticeMsg(`Status updated to "${res.status}". Unreviewed invoices are not retained to Hindsight.`)
      } else {
        setNoticeMsg(`Decision saved as "${res.status}" and retained to Hindsight memory bank.`)
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to record decision.')
    } finally {
      setSaving(false)
    }
  }

  const inv = analysis?.invoice
  const isFinalStatus = inv ? inv.status === 'Approved' || inv.status === 'Rejected' : false
  const hasNonInfoAlert = analysis
    ? analysis.alerts.some((a) => a.severity === 'Warning' || a.severity === 'Critical')
    : false
  const lineItemsSum = lineItems.reduce((acc, item) => acc + (item.amount ?? 0), 0)

  return (
    <div className="space-y-5">
      {/* Upload & Existing Invoice Selector */}
      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Upload PDF or Open Saved Invoice</h2>
            <p className="text-xs text-slate-500">
              Text-based PDF up to 10 MB • Bank numbers masked before LLM/Hindsight • Duplicate files blocked.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="saved-invoice-select" className="text-xs font-medium text-slate-600">
              Saved Invoices:
            </label>
            <select
              id="saved-invoice-select"
              value={inv?.id ?? ''}
              disabled={loadingList}
              onChange={(e) => {
                const val = e.target.value
                onSelectInvoiceId(val ? Number(val) : null)
              }}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600"
            >
              <option value="">-- Select an invoice ({savedInvoices.length}) --</option>
              {savedInvoices.map((item) => (
                <option key={item.id} value={item.id}>
                  #{item.id} • {item.supplier_name ?? 'Unknown'} • {item.invoice_number ?? item.file_name} (
                  {item.status})
                </option>
              ))}
            </select>
          </div>
        </div>

        <label
          onDragOver={(e) => {
            e.preventDefault()
            setDragActive(true)
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragActive(false)
            const file = e.dataTransfer.files?.[0]
            if (file) void handleFileUpload(file)
          }}
          className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-4 py-6 text-center transition-colors ${
            dragActive ? 'border-teal-600 bg-teal-50/50' : 'border-slate-300 bg-slate-50/70 hover:bg-slate-100/70'
          }`}
        >
          {uploading ? (
            <Loader2 className="h-6 w-6 animate-spin text-teal-700" />
          ) : (
            <UploadCloud className="h-6 w-6 text-slate-500" />
          )}
          <div className="mt-2 text-xs font-medium text-slate-800">
            {uploading
              ? 'Extracting PDF text with PyMuPDF, masking bank numbers, and analyzing with Hindsight...'
              : 'Drag and drop a supplier PDF here, or click to select a PDF file'}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {ocrAvailable ? 'PDF, PNG, JPG' : 'Text-based PDF only'} (max 10 MB). Use files from{' '}
            <span className="font-mono">sample_invoices/</span> or your own document.
          </div>
          <input
            type="file"
            accept={ocrAvailable ? '.pdf,.png,.jpg,.jpeg' : '.pdf,application/pdf'}
            disabled={uploading}
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void handleFileUpload(file)
              e.target.value = ''
            }}
          />
        </label>

        {errorMsg && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-900" role="alert">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-red-700 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            {duplicateExistingId && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null)
                  setDuplicateExistingId(null)
                  onSelectInvoiceId(duplicateExistingId)
                }}
                className="rounded bg-red-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-red-800"
              >
                Open Earlier Invoice #{duplicateExistingId}
              </button>
            )}
          </div>
        )}

        {noticeMsg && (
          <div className="mt-3 flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>{noticeMsg}</span>
          </div>
        )}
      </section>

      {analyzing && !analysis && (
        <StatePlaceholder
          state="loading"
          title="Running deterministic checks and Hindsight recall..."
          message="Fetching supplier history and generating grounded explanation."
        />
      )}

      {!analyzing && !analysis && (
        <StatePlaceholder
          state="empty"
          title="No invoice open yet"
          message="Upload a PDF above (for example from sample_invoices/) or choose an existing invoice from the Saved Invoices dropdown."
        />
      )}

      {analysis && inv && (
        <>
          {analysis.needs_supplier_confirmation && analysis.supplier_candidate && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-amber-950">
                <span className="font-semibold">Confirm Supplier Match:</span> Extracted{' '}
                <span className="font-mono">{inv.supplier_name}</span> closely matches existing supplier{' '}
                <span className="font-semibold">{analysis.supplier_candidate.candidate_name}</span> (similarity{' '}
                {Math.round(analysis.supplier_candidate.score * 100)}%).
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleConfirmSupplierMatch(true)}
                  className="rounded-md bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
                >
                  Use "{analysis.supplier_candidate.candidate_name}"
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleConfirmSupplierMatch(false)}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Create New Supplier
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* LEFT COLUMN: Document Preview & Editable Extracted Fields */}
            <div className="xl:col-span-7 space-y-5">
              <section className="rounded-lg border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-teal-700" />
                    <h3 className="text-sm font-semibold text-slate-900">
                      Document: <span className="font-mono">{inv.file_name}</span>
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={getInvoicePdfUrl(inv.id)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open PDF
                    </a>
                    <button
                      type="button"
                      onClick={() => setShowTextPreview((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {showTextPreview ? 'Hide Masked Text' : 'Show Masked Text'}
                    </button>
                  </div>
                </div>

                {showTextPreview && (
                  <pre className="mt-3 max-h-56 overflow-y-auto whitespace-pre-wrap rounded-md border border-slate-200 bg-slate-900 p-3.5 font-mono text-xs text-slate-100">
                    {inv.masked_text || 'Seeded baseline record (no extracted document text stored).'}
                  </pre>
                )}
              </section>

              <section className="rounded-lg border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Extracted Invoice Fields (Editable)</h3>
                    <p className="text-xs text-slate-500">
                      Missing values stay <span className="font-mono">null</span> and require review.
                    </p>
                  </div>
                  <StatusBadge status={inv.status} />
                </div>

                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FieldInput
                    label="Supplier Name"
                    value={supplierName}
                    onChange={setSupplierName}
                    disabled={isFinalStatus}
                    isMissing={!supplierName}
                  />
                  <FieldInput
                    label="Invoice Number"
                    value={invoiceNumber}
                    onChange={setInvoiceNumber}
                    disabled={isFinalStatus}
                    mono
                    isMissing={!invoiceNumber}
                  />
                  <FieldInput
                    label="Invoice Date"
                    value={invoiceDate}
                    onChange={setInvoiceDate}
                    disabled={isFinalStatus}
                    type="date"
                    isMissing={!invoiceDate}
                  />
                  <FieldInput
                    label="Due Date"
                    value={dueDate}
                    onChange={setDueDate}
                    disabled={isFinalStatus}
                    type="date"
                    isMissing={!dueDate}
                  />
                  <FieldInput
                    label="Total Amount"
                    value={totalAmount}
                    onChange={setTotalAmount}
                    disabled={isFinalStatus}
                    mono
                    isMissing={totalAmount === ''}
                  />
                  <FieldInput
                    label="Currency"
                    value={currency}
                    onChange={setCurrency}
                    disabled={isFinalStatus}
                    isMissing={!currency}
                  />
                  <FieldInput
                    label="Payment Terms"
                    value={paymentTerms}
                    onChange={setPaymentTerms}
                    disabled={isFinalStatus}
                    isMissing={!paymentTerms}
                  />
                  <FieldInput
                    label="Tax Amount"
                    value={taxAmount}
                    onChange={setTaxAmount}
                    disabled={isFinalStatus}
                    mono
                    isMissing={taxAmount === ''}
                  />

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700">
                      Bank Account (Last 4 Digits Displayed • Full Number Hashed & Masked)
                    </label>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="rounded-md border border-slate-200 bg-slate-100 px-2.5 py-2 font-mono text-xs text-slate-700">
                        •••• {bankLast4 || 'None'}
                      </span>
                      {!isFinalStatus && (
                        <input
                          type="text"
                          value={newBankAccount}
                          onChange={(e) => setNewBankAccount(e.target.value)}
                          placeholder="Enter full account only if correcting extracted bank..."
                          className="flex-1 min-w-[220px] rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600"
                        />
                      )}
                    </div>
                  </div>
                </div>

                {/* Line Items */}
                <div className="mt-6">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                      Line Items (Sum:{' '}
                      <span className="tabular-nums">{formatMoney(lineItemsSum, currency || 'INR')}</span>)
                    </h4>
                    {!isFinalStatus && (
                      <button
                        type="button"
                        onClick={() =>
                          setLineItems((prev) => [
                            ...prev,
                            { id: `new-${Date.now()}`, description: '', charge_type: 'standard', amount: null },
                          ])
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Line Item
                      </button>
                    )}
                  </div>
                  <div className="overflow-x-auto rounded-md border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 font-semibold">Description</th>
                          <th className="px-3 py-2 font-semibold w-32">Charge Type</th>
                          <th className="px-3 py-2 font-semibold text-right w-32">Amount</th>
                          {!isFinalStatus && <th className="px-2 py-2 w-10" aria-label="Remove" />}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white">
                        {lineItems.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-3 py-4 text-center text-slate-500">
                              No line items extracted.
                            </td>
                          </tr>
                        ) : (
                          lineItems.map((item) => (
                            <tr key={item.id}>
                              <td className="p-2">
                                <input
                                  type="text"
                                  disabled={isFinalStatus}
                                  value={item.description}
                                  onChange={(e) =>
                                    setLineItems((prev) =>
                                      prev.map((li) =>
                                        li.id === item.id ? { ...li, description: e.target.value } : li,
                                      ),
                                    )
                                  }
                                  className="w-full rounded border border-slate-200 px-2 py-1 text-xs disabled:bg-slate-50"
                                />
                              </td>
                              <td className="p-2">
                                <select
                                  disabled={isFinalStatus}
                                  value={item.charge_type}
                                  onChange={(e) =>
                                    setLineItems((prev) =>
                                      prev.map((li) =>
                                        li.id === item.id ? { ...li, charge_type: e.target.value } : li,
                                      ),
                                    )
                                  }
                                  className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs disabled:bg-slate-50"
                                >
                                  <option value="standard">standard</option>
                                  <option value="freight">freight</option>
                                  <option value="surcharge">surcharge</option>
                                  <option value="tax">tax</option>
                                </select>
                              </td>
                              <td className="p-2">
                                <input
                                  type="number"
                                  disabled={isFinalStatus}
                                  value={item.amount ?? ''}
                                  onChange={(e) =>
                                    setLineItems((prev) =>
                                      prev.map((li) =>
                                        li.id === item.id
                                          ? {
                                              ...li,
                                              amount: e.target.value === '' ? null : Number(e.target.value),
                                            }
                                          : li,
                                      ),
                                    )
                                  }
                                  className="w-full rounded border border-slate-200 px-2 py-1 text-right font-mono text-xs tabular-nums disabled:bg-slate-50"
                                />
                              </td>
                              {!isFinalStatus && (
                                <td className="p-2 text-center">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setLineItems((prev) => prev.filter((li) => li.id !== item.id))
                                    }
                                    aria-label="Remove line item"
                                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-red-600"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </td>
                              )}
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {!isFinalStatus && (
                  <div className="mt-4 flex justify-end">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSaveFields()}
                      className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {saving ? 'Saving...' : 'Save Corrections & Re-check'}
                    </button>
                  </div>
                )}
              </section>
            </div>

            {/* RIGHT COLUMN: Memory ON/OFF Analysis & Review Decision */}
            <div className="xl:col-span-5 space-y-5">
              <section className="rounded-lg border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Analysis & Hindsight Memory</h3>
                    <p className="text-xs text-slate-500">
                      Toggling calls <span className="font-mono">POST /api/invoices/{inv.id}/analyze</span>.
                    </p>
                  </div>
                  <MemorySwitch
                    memoryEnabled={memoryEnabled}
                    disabled={analyzing}
                    onToggle={(next) => void handleMemoryToggle(next)}
                  />
                </div>

                {/* Recalled Memory Zone */}
                <div className="mt-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                      Recalled Hindsight Memory
                    </span>
                    {inv.hindsight_bank_id && (
                      <span className="font-mono text-[11px] text-slate-500">{inv.hindsight_bank_id}</span>
                    )}
                  </div>

                  {!memoryEnabled ? (
                    <div className="rounded-md border border-slate-200 bg-slate-100 p-3 text-xs text-slate-600">
                      <span className="font-semibold text-slate-800">Memory is OFF.</span> Only current-invoice
                      completeness and arithmetic checks ran. No Hindsight recall was executed.
                    </div>
                  ) : !analysis.recall_succeeded ? (
                    <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                      <span className="font-semibold">Recall Failed:</span> {analysis.recall_error}. No
                      exception limits were applied.
                    </div>
                  ) : analysis.recalled_facts.length === 0 ? (
                    <div className="rounded-md border border-sky-200 bg-sky-50/70 p-3 text-xs text-sky-900">
                      Insufficient supplier history to establish a normal pattern (0 memories recalled from
                      Hindsight).
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {analysis.recalled_facts.map((fact, idx) => (
                        <div key={idx} className="rounded-md border border-teal-200 bg-teal-50/40 p-3 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-teal-900">
                              {fact.metadata?.status || fact.type || 'recalled'}
                            </span>
                            <span className="rounded bg-white px-2 py-0.5 text-[11px] font-medium text-teal-800 border border-teal-200">
                              {fact.metadata?.date || fact.occurred_start || 'Retained'}
                            </span>
                          </div>
                          <p className="mt-1 text-slate-800 leading-relaxed">{fact.text}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Deterministic Alerts */}
                <div className="mt-5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-600 mb-2">
                    Deterministic Check Alerts ({analysis.alerts.length})
                  </div>
                  {analysis.alerts.length === 0 ? (
                    <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                      All deterministic checks passed with no deviations flagged.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {analysis.alerts.map((alert, idx) => (
                        <AlertCard key={`${alert.category}-${idx}`} alert={alert} />
                      ))}
                    </div>
                  )}
                </div>

                {/* AI Explanation */}
                <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                      AI Explanation
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">{analysis.llm_provider}</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-700">{analysis.ai_explanation}</p>
                  <div className="mt-2.5 rounded border border-slate-200 bg-white px-3 py-2 text-xs">
                    <span className="font-semibold text-slate-900">Recommendation: </span>
                    <span className="text-slate-700">{analysis.ai_recommendation}</span>
                  </div>
                </div>
              </section>

              {/* Human Review Decision */}
              <section className="rounded-lg border border-slate-200 bg-white p-5">
                <h3 className="text-sm font-semibold text-slate-900">Human Review Decision</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Final decisions are logged in SQLite and retained in Hindsight (except More Info).
                </p>

                {analysis.approval_blocked && (
                  <div className="mt-3 rounded-md border border-red-200 bg-red-50 p-3.5 space-y-2.5">
                    <div className="flex items-start gap-2 text-xs text-red-900">
                      <ShieldAlert className="h-4 w-4 text-red-700 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold">Approval Blocked:</span> Record independent verification
                        through a trusted contact before approving.
                      </div>
                    </div>
                    <input
                      type="text"
                      value={verificationMethod}
                      onChange={(e) => setVerificationMethod(e.target.value)}
                      placeholder="Verification method"
                      className="w-full rounded border border-red-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={verificationNotes}
                      onChange={(e) => setVerificationNotes(e.target.value)}
                      placeholder="Trusted contact name and confirmation notes..."
                      className="w-full rounded border border-red-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={saving || !verificationNotes.trim()}
                      onClick={() => void handleRecordVerification()}
                      className="rounded-md bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-50"
                    >
                      Record Independent Verification
                    </button>
                  </div>
                )}

                {inv.verified_by_method && (
                  <div className="mt-3 flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      Verified via {inv.verified_by_method}: {inv.verified_notes}
                    </span>
                  </div>
                )}

                {isFinalStatus ? (
                  <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                    Final status: <span className="font-semibold">{inv.status}</span>
                    {inv.exception_reason && (
                      <div className="mt-1">
                        Reason: <span className="font-medium">{inv.exception_reason}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={saving || analysis.approval_blocked}
                        onClick={() => {
                          if (hasNonInfoAlert) {
                            setActionMode('approve-normal')
                          } else {
                            void handleDecision('approve')
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-3 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {analysis.approval_blocked && <Lock className="h-3.5 w-3.5" />}
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={saving || analysis.approval_blocked}
                        onClick={() => setActionMode('approve-exception')}
                        className="inline-flex items-center gap-1.5 rounded-md border border-teal-700 bg-white px-3 py-2 text-xs font-medium text-teal-800 hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Approve as Exception
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleDecision('more_info')}
                        className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        Request More Info
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => setActionMode('reject')}
                        className="rounded-md border border-red-300 bg-white px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </div>

                    {actionMode === 'approve-normal' && (
                      <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                        <div className="text-xs font-semibold text-slate-900">
                          Reason Required (Active Alerts Present)
                        </div>
                        <input
                          type="text"
                          value={decisionReason}
                          onChange={(e) => setDecisionReason(e.target.value)}
                          placeholder="Explain why you are approving despite alerts..."
                          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={saving || !decisionReason.trim()}
                            onClick={() => void handleDecision('approve')}
                            className="rounded-md bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                          >
                            Confirm Approval
                          </button>
                          <button
                            type="button"
                            onClick={() => setActionMode('none')}
                            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {actionMode === 'approve-exception' && (
                      <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                        <div className="text-xs font-semibold text-slate-900">
                          Approve with Exception (Retained to Hindsight)
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600">Charge Type</label>
                            <input
                              type="text"
                              value={exceptionChargeType}
                              onChange={(e) => setExceptionChargeType(e.target.value)}
                              className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600">
                              Max Approved ({currency || 'INR'})
                            </label>
                            <input
                              type="number"
                              value={exceptionMaxAmount}
                              onChange={(e) => setExceptionMaxAmount(e.target.value)}
                              placeholder="e.g. 5000"
                              className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600">Reason (Required)</label>
                          <input
                            type="text"
                            value={decisionReason}
                            onChange={(e) => setDecisionReason(e.target.value)}
                            placeholder="e.g. freight billed separately, approved up to 5000"
                            className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={saving || !decisionReason.trim() || !exceptionMaxAmount}
                            onClick={() => void handleDecision('approve_exception')}
                            className="rounded-md bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                          >
                            Confirm & Retain Exception
                          </button>
                          <button
                            type="button"
                            onClick={() => setActionMode('none')}
                            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {actionMode === 'reject' && (
                      <div className="mt-4 rounded-md border border-red-200 bg-red-50/50 p-3.5 space-y-2.5">
                        <div className="text-xs font-semibold text-red-900">Reject Invoice (Reason Required)</div>
                        <input
                          type="text"
                          value={decisionReason}
                          onChange={(e) => setDecisionReason(e.target.value)}
                          placeholder="Reason for rejecting..."
                          className="w-full rounded border border-red-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={saving || !decisionReason.trim()}
                            onClick={() => void handleDecision('reject')}
                            className="rounded-md bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-50"
                          >
                            Confirm Rejection
                          </button>
                          <button
                            type="button"
                            onClick={() => setActionMode('none')}
                            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function FieldInput({
  label,
  value,
  onChange,
  type = 'text',
  mono = false,
  isMissing = false,
  disabled = false,
}: {
  label: string
  value: string
  onChange: (val: string) => void
  type?: string
  mono?: boolean
  isMissing?: boolean
  disabled?: boolean
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-medium text-slate-700">{label}</label>
        {isMissing && (
          <span className="inline-flex items-center gap-1 rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
            <AlertCircle className="h-3 w-3" />
            null — Review
          </span>
        )}
      </div>
      <input
        type={type}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={isMissing ? 'Not extracted (null)' : undefined}
        className={`mt-1 w-full rounded-md border px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 disabled:bg-slate-50 ${
          isMissing ? 'border-amber-300 bg-amber-50/30' : 'border-slate-300 bg-white'
        } ${mono ? 'font-mono tabular-nums' : ''}`}
      />
    </div>
  )
}
