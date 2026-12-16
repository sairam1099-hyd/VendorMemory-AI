export type NavPage = 'upload-review' | 'suppliers' | 'memory-center'

export type PreviewUiState = 'ready' | 'loading' | 'empty' | 'error'

export type AlertSeverity = 'Info' | 'Warning' | 'Critical'

export type ReviewStatus =
  | 'Pending Review'
  | 'Verification Required'
  | 'More Information Required'
  | 'Approved'
  | 'Rejected'

export interface LineItem {
  id: string
  description: string
  chargeType: string
  amount: number | null
}

export interface InvoiceAlert {
  id: string
  title: string
  category: string
  severity: AlertSeverity
  currentValue: string
  previousVerifiedValue: string
  evidence: string
  recommendedAction: string
  requiresMemory: boolean
}

export interface RecalledFact {
  id: string
  factType: 'Normal Baseline' | 'Approved Exception' | 'Verified Change' | 'Rejected Exception'
  summary: string
  source: string
  date: string
  status: 'Recalled' | 'Superseded' | 'Failed - Retry'
  chargeType?: string
  maxApprovedAmount?: number
}

export interface SampleInvoiceScenario {
  id: string
  label: string
  shortDescription: string
  fileName: string
  fileHash: string
  status: ReviewStatus
  supplierName: string
  supplierNormalized: string
  invoiceNumber: string
  invoiceDate: string | null
  dueDate: string | null
  currency: string
  subtotal: number | null
  taxAmount: number | null
  totalAmount: number | null
  paymentTerms: string | null
  bankLast4: string | null
  lineItems: LineItem[]
  pdfExcerpt: string[]
  alertsMemoryOff: InvoiceAlert[]
  alertsMemoryOn: InvoiceAlert[]
  recalledFacts: RecalledFact[]
  aiExplanationMemoryOff: string
  aiRecommendationMemoryOff: string
  aiExplanationMemoryOn: string
  aiRecommendationMemoryOn: string
}

export interface SupplierProfile {
  id: string
  name: string
  normalizedName: string
  bankId: string
  usualTerms: string
  currency: string
  typicalMedianAmount: number | null
  billingFrequency: string
  trustedContact: string
  maskedBank: string
  approvedCount: number
  exceptionsCount: number
  recentInvoices: Array<{
    invoiceNumber: string
    date: string
    amount: number
    currency: string
    status: ReviewStatus
    note?: string
  }>
  rememberedFacts: RecalledFact[]
}

export interface MemoryEvent {
  id: string
  operation: 'Retain' | 'Recall'
  supplierName: string
  bankId: string
  timestamp: string
  status: 'Success' | 'Failed'
  errorMessage?: string
  newData: string
  recalledMemory: string
  aiExplanation: string
  humanOutcome: string
}
