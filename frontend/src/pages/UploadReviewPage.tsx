import { useEffect, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FileText,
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
import { LineItem, PreviewUiState, ReviewStatus, SampleInvoiceScenario } from '../types/preview'
import { formatMoney } from '../utils/formatters'
import { SAMPLE_SCENARIOS } from '../utils/sampleData'

interface UploadReviewPageProps {
  uiState: PreviewUiState
  onResetState: () => void
}

export function UploadReviewPage({ uiState, onResetState }: UploadReviewPageProps) {
  const [selectedId, setSelectedId] = useState<string>(SAMPLE_SCENARIOS[0].id)
  const [memoryEnabled, setMemoryEnabled] = useState<boolean>(true)
  const [showPdfPreview, setShowPdfPreview] = useState<boolean>(true)
  const [dragActive, setDragActive] = useState<boolean>(false)
  const [uploadProgress, setUploadProgress] = useState<number | null>(null)
  const [droppedFileName, setDroppedFileName] = useState<string | null>(null)

  const baseScenario: SampleInvoiceScenario =
    SAMPLE_SCENARIOS.find((s) => s.id === selectedId) ?? SAMPLE_SCENARIOS[0]

  // Editable preview state
  const [supplierName, setSupplierName] = useState(baseScenario.supplierName)
  const [invoiceNumber, setInvoiceNumber] = useState(baseScenario.invoiceNumber)
  const [invoiceDate, setInvoiceDate] = useState(baseScenario.invoiceDate ?? '')
  const [dueDate, setDueDate] = useState(baseScenario.dueDate ?? '')
  const [currency, setCurrency] = useState(baseScenario.currency)
  const [paymentTerms, setPaymentTerms] = useState(baseScenario.paymentTerms ?? '')
  const [taxAmount, setTaxAmount] = useState(baseScenario.taxAmount === null ? '' : String(baseScenario.taxAmount))
  const [totalAmount, setTotalAmount] = useState(
    baseScenario.totalAmount === null ? '' : String(baseScenario.totalAmount),
  )
  const [bankLast4, setBankLast4] = useState(baseScenario.bankLast4 ?? '')
  const [lineItems, setLineItems] = useState<LineItem[]>(baseScenario.lineItems)
  const [reviewStatus, setReviewStatus] = useState<ReviewStatus>(baseScenario.status)
  const [saveNotice, setSaveNotice] = useState<string | null>(null)

  // Review workflow controls
  const [actionMode, setActionMode] = useState<'none' | 'approve-exception' | 'reject' | 'more-info'>('none')
  const [decisionReason, setDecisionReason] = useState('')
  const [exceptionChargeType, setExceptionChargeType] = useState('freight')
  const [exceptionMaxAmount, setExceptionMaxAmount] = useState('5000')
  const [verifiedOutOfBand, setVerifiedOutOfBand] = useState(false)
  const [verificationMethod, setVerificationMethod] = useState('Phone call to trusted supplier finance contact')
  const [verificationNotes, setVerificationNotes] = useState('')
  const [outcomeBanner, setOutcomeBanner] = useState<{
    message: string
    retained: boolean
  } | null>(null)

  useEffect(() => {
    setSupplierName(baseScenario.supplierName)
    setInvoiceNumber(baseScenario.invoiceNumber)
    setInvoiceDate(baseScenario.invoiceDate ?? '')
    setDueDate(baseScenario.dueDate ?? '')
    setCurrency(baseScenario.currency)
    setPaymentTerms(baseScenario.paymentTerms ?? '')
    setTaxAmount(baseScenario.taxAmount === null ? '' : String(baseScenario.taxAmount))
    setTotalAmount(baseScenario.totalAmount === null ? '' : String(baseScenario.totalAmount))
    setBankLast4(baseScenario.bankLast4 ?? '')
    setLineItems(baseScenario.lineItems)
    setReviewStatus(baseScenario.status)
    setSaveNotice(null)
    setActionMode('none')
    setDecisionReason('')
    setVerifiedOutOfBand(false)
    setVerificationNotes('')
    setOutcomeBanner(null)
    setDroppedFileName(null)
    setUploadProgress(null)
  }, [baseScenario])

  if (uiState === 'loading') {
    return (
      <StatePlaceholder
        state="loading"
        title="Extracting PDF text and querying Hindsight supplier bank..."
        message="Running PyMuPDF extraction, masking bank identifiers, and recalling verified supplier history."
      />
    )
  }

  if (uiState === 'empty') {
    return (
      <StatePlaceholder
        state="empty"
        title="No invoice selected for review"
        message="Upload a synthetic supplier PDF (up to 10 MB) or load a sample scenario to inspect extraction, Memory ON/OFF analysis, and review controls."
        onAction={onResetState}
        actionLabel="Load Sample Invoice"
      />
    )
  }

  if (uiState === 'error') {
    return (
      <StatePlaceholder
        state="error"
        title="Hindsight Recall Temporarily Unavailable (429 / Timeout)"
        message="Deterministic current-invoice checks still ran, but historical memory could not be recalled. Exception limits were not applied automatically."
        onAction={onResetState}
        actionLabel="Retry Recall"
      />
    )
  }

  const activeAlerts = memoryEnabled ? baseScenario.alertsMemoryOn : baseScenario.alertsMemoryOff
  const hasCriticalAlert = activeAlerts.some((a) => a.severity === 'Critical')
  const hasAnyWarningOrCritical = activeAlerts.some((a) => a.severity === 'Warning' || a.severity === 'Critical')
  const approvalBlocked = hasCriticalAlert && !verifiedOutOfBand
  const isFinalStatus = reviewStatus === 'Approved' || reviewStatus === 'Rejected'

  const simulateFileDrop = (fileName: string) => {
    setDroppedFileName(fileName)
    setUploadProgress(35)
    window.setTimeout(() => setUploadProgress(80), 180)
    window.setTimeout(() => {
      setUploadProgress(100)
      setSaveNotice(`Preview simulated extraction for "${fileName}". Fields below show sample data.`)
    }, 380)
  }

  const handleSaveFields = () => {
    setSaveNotice('Saved corrected invoice fields to preview draft (SQLite persistence enabled after backend wiring).')
  }

  const handleUpdateLineItem = (id: string, patch: Partial<LineItem>) => {
    setLineItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)))
  }

  const handleAddLineItem = () => {
    setLineItems((prev) => [
      ...prev,
      { id: `li-${Date.now()}`, description: '', chargeType: 'standard', amount: null },
    ])
  }

  const handleRemoveLineItem = (id: string) => {
    setLineItems((prev) => prev.filter((item) => item.id !== id))
  }

  const handleApproveNormal = () => {
    if (hasAnyWarningOrCritical && !decisionReason.trim()) {
      setActionMode('approve-exception')
      return
    }
    setReviewStatus('Approved')
    setOutcomeBanner({
      message: `Approved by Priya Nair (AP Lead). Normal supplier baseline retained to Hindsight bank ${baseScenario.supplierNormalized}.`,
      retained: true,
    })
  }

  const handleConfirmExceptionApproval = () => {
    if (!decisionReason.trim()) return
    setReviewStatus('Approved')
    setActionMode('none')
    setOutcomeBanner({
      message: `Approved as Exception (${exceptionChargeType}, max ${formatMoney(
        Number(exceptionMaxAmount) || 0,
        currency,
      )}). Reason: "${decisionReason}". Retained to Hindsight as a labelled exception.`,
      retained: true,
    })
  }

  const handleConfirmReject = () => {
    if (!decisionReason.trim()) return
    setReviewStatus('Rejected')
    setActionMode('none')
    setOutcomeBanner({
      message: `Rejected by Priya Nair (AP Lead). Reason: "${decisionReason}". Retained to Hindsight only as a labelled exception.`,
      retained: true,
    })
  }

  const handleConfirmMoreInfo = () => {
    setReviewStatus('More Information Required')
    setActionMode('none')
    setOutcomeBanner({
      message: 'Marked as More Information Required. Unreviewed draft is NOT retained as verified fact in Hindsight.',
      retained: false,
    })
  }

  const lineItemsSum = lineItems.reduce((acc, item) => acc + (item.amount ?? 0), 0)

  return (
    <div className="space-y-5">
      {/* Sample Scenario Bar */}
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Sample Review Scenarios</h2>
              <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                Sample Data
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Switch scenarios to inspect how Memory OFF vs Memory ON changes alerts, recalled limits, and actions.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_SCENARIOS.map((scenario) => {
              const active = scenario.id === selectedId
              return (
                <button
                  key={scenario.id}
                  type="button"
                  onClick={() => setSelectedId(scenario.id)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                    active
                      ? 'border-teal-700 bg-teal-50 text-teal-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {scenario.label}
                </button>
              )
            })}
          </div>
        </div>
      </section>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN (7/12): Upload, Preview & Editable Fields */}
        <div className="xl:col-span-7 space-y-5">
          {/* Upload Dropzone */}
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-teal-700" />
                <h2 className="text-sm font-semibold text-slate-900">1. Invoice Document & Extraction</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowPdfPreview((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                <Eye className="h-3.5 w-3.5" />
                {showPdfPreview ? 'Hide Text Preview' : 'Show Text Preview'}
              </button>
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
                if (file) simulateFileDrop(file.name)
              }}
              className={`mt-3 flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-4 py-5 text-center transition-colors ${
                dragActive ? 'border-teal-600 bg-teal-50/50' : 'border-slate-300 bg-slate-50/70 hover:bg-slate-100/70'
              }`}
            >
              <UploadCloud className="h-6 w-6 text-slate-500" />
              <div className="mt-2 text-xs font-medium text-slate-800">
                Drag and drop a text-based PDF here, or click to simulate file selection
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                PDF only in P0 (PNG/JPG OCR in P1) • Max 10 MB • Active file:{' '}
                <span className="font-mono text-slate-700">{droppedFileName ?? baseScenario.fileName}</span>
              </div>
              <input
                type="file"
                accept=".pdf"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) simulateFileDrop(file.name)
                }}
              />
            </label>

            {uploadProgress !== null && (
              <div className="mt-3">
                <div className="flex justify-between text-[11px] text-slate-600">
                  <span>Extracting text & masking bank numbers...</span>
                  <span className="tabular-nums">{uploadProgress}%</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full bg-teal-700 transition-all duration-200"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {showPdfPreview && (
              <div className="mt-3 rounded-md border border-slate-200 bg-slate-900 p-3.5 font-mono text-xs text-slate-100 space-y-1">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1.5">
                  Extracted Document Text (Untrusted Input • Bank Masked Before LLM)
                </div>
                {baseScenario.pdfExcerpt.map((line, i) => (
                  <div key={i} className="leading-relaxed">
                    {line}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Editable Extracted Fields */}
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">2. New Invoice Data (Editable)</h2>
                <p className="text-xs text-slate-500">
                  Missing fields remain <span className="font-mono">null</span> and are flagged for review—never guessed.
                </p>
              </div>
              <StatusBadge status={reviewStatus} />
            </div>

            {saveNotice && (
              <div className="mt-3 flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{saveNotice}</span>
              </div>
            )}

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FieldInput label="Supplier Name" value={supplierName} onChange={setSupplierName} />
              <FieldInput label="Invoice Number" value={invoiceNumber} onChange={setInvoiceNumber} mono />
              <FieldInput label="Invoice Date" value={invoiceDate} onChange={setInvoiceDate} type="date" />
              <FieldInput
                label="Due Date"
                value={dueDate}
                onChange={setDueDate}
                type="date"
                isMissing={!dueDate}
              />
              <FieldInput
                label="Total Amount"
                value={totalAmount}
                onChange={setTotalAmount}
                mono
                isMissing={!totalAmount}
              />
              <FieldInput label="Currency" value={currency} onChange={setCurrency} />
              <FieldInput label="Payment Terms" value={paymentTerms} onChange={setPaymentTerms} />
              <FieldInput
                label="Tax Amount"
                value={taxAmount}
                onChange={setTaxAmount}
                mono
                isMissing={taxAmount === ''}
              />
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700">
                  Bank Account (Last 4 Digits Only — Masked for LLM & Hindsight)
                </label>
                <div className="mt-1 flex items-center gap-2">
                  <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2.5 py-2 text-xs font-mono text-slate-600">
                    ••••
                  </div>
                  <input
                    type="text"
                    maxLength={4}
                    value={bankLast4}
                    onChange={(e) => setBankLast4(e.target.value)}
                    className="w-28 rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600"
                  />
                  <span className="text-xs text-slate-500">
                    Stored as last 4 + keyed HMAC hash; never stored or sent in plaintext.
                  </span>
                </div>
              </div>
            </div>

            {/* Line Items Table */}
            <div className="mt-6">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Line Items (Sum: <span className="tabular-nums">{formatMoney(lineItemsSum, currency)}</span>)
                </h3>
                <button
                  type="button"
                  onClick={handleAddLineItem}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Line Item
                </button>
              </div>
              <div className="overflow-x-auto rounded-md border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-600">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Description</th>
                      <th className="px-3 py-2 font-semibold w-32">Charge Type</th>
                      <th className="px-3 py-2 font-semibold text-right w-32">Amount ({currency})</th>
                      <th className="px-2 py-2 w-10" aria-label="Remove" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {lineItems.map((item) => (
                      <tr key={item.id}>
                        <td className="p-2">
                          <input
                            type="text"
                            value={item.description}
                            onChange={(e) => handleUpdateLineItem(item.id, { description: e.target.value })}
                            className="w-full rounded border border-slate-200 px-2 py-1 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                          />
                        </td>
                        <td className="p-2">
                          <select
                            value={item.chargeType}
                            onChange={(e) => handleUpdateLineItem(item.id, { chargeType: e.target.value })}
                            className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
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
                            value={item.amount ?? ''}
                            onChange={(e) =>
                              handleUpdateLineItem(item.id, {
                                amount: e.target.value === '' ? null : Number(e.target.value),
                              })
                            }
                            className="w-full rounded border border-slate-200 px-2 py-1 text-right font-mono text-xs tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none"
                          />
                        </td>
                        <td className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveLineItem(item.id)}
                            aria-label="Remove line item"
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={handleSaveFields}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                <Save className="h-3.5 w-3.5" />
                Save Field Corrections
              </button>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN (5/12): Memory Switch, Recalled Context, Checks, AI Explanation & Review */}
        <div className="xl:col-span-5 space-y-5">
          {/* Memory Switch & Analysis Header */}
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">3. Analysis & Memory Comparison</h2>
                <p className="text-xs text-slate-500">Toggle Hindsight recall to compare analysis quality.</p>
              </div>
              <MemorySwitch memoryEnabled={memoryEnabled} onToggle={setMemoryEnabled} />
            </div>

            {/* Recalled Memory Zone */}
            <div className="mt-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-600 mb-2">
                Recalled Hindsight Memory
              </div>
              {!memoryEnabled ? (
                <div className="rounded-md border border-slate-200 bg-slate-100 p-3 text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">Memory is OFF.</span> Hindsight recall is disabled;
                  only current-invoice completeness, arithmetic, and exact duplicate checks are shown below.
                </div>
              ) : baseScenario.recalledFacts.length === 0 ? (
                <div className="rounded-md border border-sky-200 bg-sky-50/70 p-3 text-xs text-sky-900">
                  Insufficient supplier history to establish a normal pattern (0 recalled memories in Hindsight for{' '}
                  <span className="font-mono">{baseScenario.supplierNormalized}</span>).
                </div>
              ) : (
                <div className="space-y-2">
                  {baseScenario.recalledFacts.map((fact) => (
                    <div key={fact.id} className="rounded-md border border-teal-200 bg-teal-50/40 p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-teal-900">{fact.factType}</span>
                        <span className="rounded bg-white px-2 py-0.5 text-[11px] font-medium text-teal-800 border border-teal-200">
                          {fact.status} • {fact.date}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-800 leading-relaxed">{fact.summary}</p>
                      <div className="mt-1 text-[11px] text-slate-500">Source: {fact.source}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Deterministic Check Alerts */}
            <div className="mt-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-600 mb-2">
                Deterministic Check Results ({activeAlerts.length})
              </div>
              <div className="space-y-3">
                {activeAlerts.map((alert) => (
                  <AlertCard key={alert.id} alert={alert} />
                ))}
              </div>
            </div>

            {/* AI Explanation Zone */}
            <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                  AI Explanation (Grounded)
                </span>
                <span className="text-[11px] text-slate-500">Explains only • Never decides checks</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-700">
                {memoryEnabled ? baseScenario.aiExplanationMemoryOn : baseScenario.aiExplanationMemoryOff}
              </p>
              <div className="mt-2.5 rounded border border-slate-200 bg-white px-3 py-2 text-xs">
                <span className="font-semibold text-slate-900">Recommendation: </span>
                <span className="text-slate-700">
                  {memoryEnabled ? baseScenario.aiRecommendationMemoryOn : baseScenario.aiRecommendationMemoryOff}
                </span>
              </div>
            </div>
          </section>

          {/* Human Review Workflow */}
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">4. Human Review Decision</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              VendorMemory AI never pays or connects to banks. A human reviewer always makes the final decision.
            </p>

            {outcomeBanner && (
              <div
                className={`mt-3 rounded-md border p-3 text-xs ${
                  outcomeBanner.retained
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                <div className="font-semibold">Decision Recorded</div>
                <p className="mt-1">{outcomeBanner.message}</p>
              </div>
            )}

            {/* Critical Alert Verification Gate */}
            {hasCriticalAlert && !verifiedOutOfBand && (
              <div className="mt-3 rounded-md border border-red-200 bg-red-50 p-3.5 space-y-2.5">
                <div className="flex items-start gap-2 text-xs text-red-900">
                  <ShieldAlert className="h-4 w-4 text-red-700 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold">Approval Blocked:</span> A Critical alert requires independent
                    verification through a trusted contact before approval is permitted.
                  </div>
                </div>
                <input
                  type="text"
                  value={verificationMethod}
                  onChange={(e) => setVerificationMethod(e.target.value)}
                  placeholder="Verification method (e.g., Callback to known number)"
                  className="w-full rounded border border-red-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                />
                <input
                  type="text"
                  value={verificationNotes}
                  onChange={(e) => setVerificationNotes(e.target.value)}
                  placeholder="Enter contact name and confirmation note..."
                  className="w-full rounded border border-red-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (verificationNotes.trim()) setVerifiedOutOfBand(true)
                  }}
                  disabled={!verificationNotes.trim()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-50"
                >
                  Record Independent Verification
                </button>
              </div>
            )}

            {hasCriticalAlert && verifiedOutOfBand && (
              <div className="mt-3 flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  Independent verification recorded ({verificationMethod}: {verificationNotes}). Approval unlocked.
                </span>
              </div>
            )}

            {/* Action Buttons */}
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={approvalBlocked || isFinalStatus}
                onClick={handleApproveNormal}
                className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-3 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                {approvalBlocked && <Lock className="h-3.5 w-3.5" />}
                Approve
              </button>
              <button
                type="button"
                disabled={approvalBlocked || isFinalStatus}
                onClick={() => setActionMode('approve-exception')}
                className="inline-flex items-center gap-1.5 rounded-md border border-teal-700 bg-white px-3 py-2 text-xs font-medium text-teal-800 hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                Approve as Exception
              </button>
              <button
                type="button"
                disabled={isFinalStatus}
                onClick={handleConfirmMoreInfo}
                className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                Request More Info
              </button>
              <button
                type="button"
                disabled={isFinalStatus}
                onClick={() => setActionMode('reject')}
                className="inline-flex items-center rounded-md border border-red-300 bg-white px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
              >
                Reject
              </button>
            </div>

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
                      Max Approved ({currency})
                    </label>
                    <input
                      type="number"
                      value={exceptionMaxAmount}
                      onChange={(e) => setExceptionMaxAmount(e.target.value)}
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
                    placeholder="e.g. freight billed separately, approved up to ₹5,000"
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleConfirmExceptionApproval}
                    disabled={!decisionReason.trim()}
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
                  placeholder="Explain why this invoice is rejected..."
                  className="w-full rounded border border-red-200 bg-white px-2.5 py-1.5 text-xs"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleConfirmReject}
                    disabled={!decisionReason.trim()}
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
          </section>
        </div>
      </div>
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
}: {
  label: string
  value: string
  onChange: (val: string) => void
  type?: string
  mono?: boolean
  isMissing?: boolean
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
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={isMissing ? 'Not extracted (null)' : undefined}
        className={`mt-1 w-full rounded-md border px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 ${
          isMissing ? 'border-amber-300 bg-amber-50/30' : 'border-slate-300 bg-white'
        } ${mono ? 'font-mono tabular-nums' : ''}`}
      />
    </div>
  )
}
