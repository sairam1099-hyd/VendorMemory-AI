import {
  ActiveAlertItem,
  DashboardSummary,
  HealthResponse,
  InvoiceAnalysisResponse,
  InvoiceListItem,
  LineItem,
  MemoryLogsResponse,
  ReflectResponse,
  SupplierDetailResponse,
  SupplierSummary,
} from '../types/api'

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '/api'

export class ApiError extends Error {
  status: number
  detail: unknown

  constructor(message: string, status: number, detail?: unknown) {
    super(message)
    this.status = status
    this.detail = detail
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, init)
  const text = await res.text()
  let parsed: unknown = null
  try {
    parsed = text ? JSON.parse(text) : null
  } catch {
    parsed = text
  }

  if (!res.ok) {
    const detail = (parsed as { detail?: unknown } | null)?.detail ?? parsed
    const msg =
      typeof detail === 'string'
        ? detail
        : typeof detail === 'object' && detail !== null && 'message' in detail
          ? String((detail as { message: unknown }).message)
          : `Request failed (${res.status})`
    throw new ApiError(msg, res.status, detail)
  }

  return parsed as T
}

export async function getHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>('/health')
}

export async function resetAndSeedDemo(): Promise<{ status: string; message: string }> {
  return requestJson('/health/demo-reset', { method: 'POST' })
}

export async function getDashboard(): Promise<DashboardSummary> {
  return requestJson<DashboardSummary>('/dashboard')
}

export async function getAlerts(): Promise<ActiveAlertItem[]> {
  const data = await requestJson<{ alerts: ActiveAlertItem[] }>('/alerts')
  return data.alerts
}

export async function listInvoices(): Promise<InvoiceListItem[]> {
  const data = await requestJson<{ invoices: InvoiceListItem[] }>('/invoices')
  return data.invoices
}

export async function uploadInvoicePdf(file: File): Promise<InvoiceAnalysisResponse> {
  const formData = new FormData()
  formData.append('file', file)
  return requestJson<InvoiceAnalysisResponse>('/invoices/upload', {
    method: 'POST',
    body: formData,
  })
}

export async function analyzeInvoice(
  invoiceId: number,
  memoryEnabled: boolean,
): Promise<InvoiceAnalysisResponse> {
  return requestJson<InvoiceAnalysisResponse>(`/invoices/${invoiceId}/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ memory_enabled: memoryEnabled }),
  })
}

export async function updateInvoice(
  invoiceId: number,
  payload: {
    supplier_name?: string | null
    confirmed_supplier_id?: number | null
    create_new_supplier?: boolean
    invoice_number?: string | null
    invoice_date?: string | null
    due_date?: string | null
    currency?: string | null
    payment_terms?: string | null
    subtotal?: number | null
    tax_amount?: number | null
    total_amount?: number | null
    bank_last4?: string | null
    new_bank_account?: string | null
    line_items?: LineItem[]
  },
): Promise<InvoiceAnalysisResponse> {
  return requestJson<InvoiceAnalysisResponse>(`/invoices/${invoiceId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export async function verifyInvoiceContact(
  invoiceId: number,
  method: string,
  notes: string,
): Promise<InvoiceAnalysisResponse> {
  return requestJson<InvoiceAnalysisResponse>(`/invoices/${invoiceId}/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ method, notes }),
  })
}

export async function submitInvoiceDecision(
  invoiceId: number,
  payload: {
    decision: 'approve' | 'approve_exception' | 'more_info' | 'reject'
    reason?: string
    charge_type?: string
    max_approved_amount?: number
  },
): Promise<{ status: string; retain_status: string | null; retain_error?: string | null }> {
  return requestJson(`/invoices/${invoiceId}/decision`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export async function listSuppliers(): Promise<SupplierSummary[]> {
  const data = await requestJson<{ suppliers: SupplierSummary[] }>('/suppliers')
  return data.suppliers
}

export async function getSupplierDetail(supplierId: number): Promise<SupplierDetailResponse> {
  return requestJson<SupplierDetailResponse>(`/suppliers/${supplierId}`)
}

export async function recordVerifiedSupplierChange(
  supplierId: number,
  payload: {
    field_name: 'verified_terms' | 'verified_currency' | 'verified_bank'
    new_value: string
    verification_method: string
  },
): Promise<{ retain_status: string; retain_error?: string | null; old_value: string | null; new_value: string }> {
  return requestJson(`/suppliers/${supplierId}/verified-change`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export async function getMemoryLogs(): Promise<MemoryLogsResponse> {
  return requestJson<MemoryLogsResponse>('/memory/logs')
}

export async function retryMemoryRetain(
  operationId: number,
): Promise<{ id: number; status: string; error_message?: string | null }> {
  return requestJson(`/memory/retry/${operationId}`, {
    method: 'POST',
  })
}

export async function reflectOnSupplier(
  supplierId: number,
  query: string,
): Promise<ReflectResponse> {
  return requestJson<ReflectResponse>('/memory/reflect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ supplier_id: supplierId, query }),
  })
}

export function getInvoicePdfUrl(invoiceId: number): string {
  return `${API_BASE}/invoices/${invoiceId}/pdf`
}
