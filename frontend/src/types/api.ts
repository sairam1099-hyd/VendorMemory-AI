export type NavPage =
  | 'dashboard'
  | 'upload-review'
  | 'approvals'
  | 'invoices'
  | 'alerts'
  | 'suppliers'
  | 'memory-center'
  | 'settings'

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
  charge_type: string
  amount: number | null
}

export interface DeterministicAlert {
  title: string
  category: string
  severity: AlertSeverity
  current_value: string
  previous_verified_value: string
  evidence: string
  recommended_action: string
}

export interface ActiveAlertItem extends DeterministicAlert {
  invoice_id: number
  invoice_number: string | null
  supplier_name: string | null
  invoice_status: ReviewStatus
  total_amount: number | null
  currency: string | null
}

export interface RecalledFact {
  text: string
  type: string
  tags: string[]
  metadata: Record<string, string>
  occurred_start?: string
}

export interface InvoiceRecord {
  id: number
  supplier_id: number | null
  supplier_name: string | null
  supplier_normalized: string | null
  hindsight_bank_id: string | null
  invoice_number: string | null
  invoice_date: string | null
  due_date: string | null
  currency: string | null
  payment_terms: string | null
  subtotal: number | null
  tax_amount: number | null
  total_amount: number | null
  bank_last4: string | null
  file_name: string
  file_hash: string
  masked_text: string | null
  status: ReviewStatus
  is_exception: boolean
  exception_charge_type: string | null
  exception_max_amount: number | null
  exception_reason: string | null
  verified_by_method: string | null
  verified_notes: string | null
  created_at: string
  updated_at: string
  line_items: LineItem[]
}

export interface InvoiceAnalysisResponse {
  invoice: InvoiceRecord
  memory_enabled: boolean
  recall_succeeded: boolean
  recall_error: string | null
  recalled_facts: RecalledFact[]
  alerts: DeterministicAlert[]
  ai_explanation: string
  ai_recommendation: string
  llm_provider: string
  has_critical_alert: boolean
  approval_blocked: boolean
  extraction_provider?: string
  needs_supplier_confirmation?: boolean
  supplier_candidate?: {
    candidate_id: number
    candidate_name: string
    score: number
  } | null
}

export interface InvoiceListItem {
  id: number
  invoice_number: string | null
  invoice_date: string | null
  due_date: string | null
  total_amount: number | null
  currency: string | null
  payment_terms: string | null
  status: ReviewStatus
  is_exception: number
  file_name: string
  bank_last4: string | null
  created_at: string
  supplier_name: string | null
}

export interface SupplierSummary {
  id: number
  name: string
  normalized_name: string
  hindsight_bank_id: string
  verified_terms: string | null
  verified_currency: string | null
  verified_bank_last4: string | null
  trusted_contact: string | null
  typical_median_amount: number | null
  billing_frequency: string
  approved_count: number
  exceptions_count: number
}

export interface SupplierDetailResponse {
  supplier: {
    id: number
    name: string
    normalized_name: string
    hindsight_bank_id: string
    verified_terms: string | null
    verified_currency: string | null
    verified_bank_last4: string | null
    trusted_contact: string | null
  }
  invoices: Array<{
    id: number
    invoice_number: string | null
    invoice_date: string | null
    total_amount: number | null
    currency: string | null
    status: ReviewStatus
    is_exception: number
    exception_reason: string | null
  }>
  recalled_facts: RecalledFact[]
  recall_succeeded: boolean
  recall_error: string | null
  memory_operations: Array<{
    id: number
    operation: string
    status: string
    payload_summary: string | null
    recalled_summary: string | null
    error_message: string | null
    created_at: string
  }>
}

export interface MemoryLogItem {
  id: number
  supplier_id: number | null
  invoice_id: number | null
  bank_id: string
  operation: 'retain' | 'recall' | 'reflect'
  status: 'success' | 'failed'
  payload_summary: string | null
  recalled_summary: string | null
  ai_explanation: string | null
  human_outcome: string | null
  error_message: string | null
  created_at: string
  supplier_name: string | null
  invoice_number: string | null
  invoice_status: string | null
}

export interface MemoryLogsResponse {
  counts: {
    retained_success: number
    recall_success: number
    reflect_success?: number
    failed_count: number
  }
  events: MemoryLogItem[]
}

export interface ReflectResponse {
  supplier_id: number
  supplier_name: string
  bank_id: string
  query: string
  succeeded: boolean
  reflection: string
  error_message: string | null
}

export interface CurrencyTotal {
  currency: string
  approved_total: number
  pending_total: number
  rejected_total: number
  invoice_count: number
}

export interface DashboardSummary {
  counts: {
    total_invoices: number
    pending_review: number
    verification_required: number
    more_info_required: number
    approved: number
    rejected: number
    exceptions_approved: number
    suppliers_count: number
    retain_success: number
    retain_total: number
    recall_success: number
  }
  currency_totals: CurrencyTotal[]
  recent_invoices: Array<{
    id: number
    invoice_number: string | null
    invoice_date: string | null
    total_amount: number | null
    currency: string | null
    status: ReviewStatus
    is_exception: number
    supplier_name: string | null
  }>
}

export interface HealthResponse {
  status: string
  sqlite_connected: boolean
  hindsight_configured: boolean
  hindsight_base_url: string
  hindsight_bank_prefix: string
  gemini_configured: boolean
  gemini_model: string
  zai_configured: boolean
  zai_model: string
  ocr_available: boolean
  reviewer: string
  thresholds: {
    amount_deviation_pct: number
    amount_min_history: number
    frequency_deviation_pct: number
    frequency_min_history: number
    arithmetic_tolerance: number
    max_upload_mb: number
  }
}
