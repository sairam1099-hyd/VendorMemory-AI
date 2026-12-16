import { useEffect, useState } from 'react'
import { Menu } from 'lucide-react'
import { Sidebar } from './components/Sidebar'
import { MemoryCenterPage } from './pages/MemoryCenterPage'
import { SuppliersPage } from './pages/SuppliersPage'
import { UploadReviewPage } from './pages/UploadReviewPage'
import { getHealth } from './services/api'
import { NavPage } from './types/api'

const PAGE_META: Record<NavPage, { title: string; subtitle: string }> = {
  'upload-review': {
    title: 'Upload & Review Invoice',
    subtitle: 'Extract PDF fields, compare against Hindsight supplier memory, and record human decisions.',
  },
  suppliers: {
    title: 'Suppliers & Verified History',
    subtitle: 'SQLite supplier baselines paired with live Vectorize Hindsight memory recall.',
  },
  'memory-center': {
    title: 'Memory Center',
    subtitle: 'Timeline of real Hindsight Retain and Recall operations.',
  },
}

export function App() {
  const [activePage, setActivePage] = useState<NavPage>('upload-review')
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<number | null>(null)
  const [reviewerName, setReviewerName] = useState('Priya Nair (AP Lead)')
  const [backendStatus, setBackendStatus] = useState<'checking' | 'connected' | 'offline'>('checking')
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    getHealth()
      .then((h) => {
        setReviewerName(h.reviewer)
        setBackendStatus(h.sqlite_connected ? 'connected' : 'offline')
      })
      .catch(() => {
        setBackendStatus('offline')
      })
  }, [])

  const meta = PAGE_META[activePage]

  const handleOpenInvoice = (invoiceId: number) => {
    setSelectedInvoiceId(invoiceId)
    setActivePage('upload-review')
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        reviewerName={reviewerName}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-sm px-4 sm:px-6 py-3.5">
          <div className="mx-auto max-w-[1440px] flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation"
                className="lg:hidden rounded-md border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div>
                <h1 className="text-lg font-semibold text-slate-900">{meta.title}</h1>
                <p className="text-xs text-slate-500">{meta.subtitle}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-medium ${
                  backendStatus === 'connected'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : backendStatus === 'offline'
                      ? 'border-red-200 bg-red-50 text-red-800'
                      : 'border-slate-200 bg-slate-100 text-slate-600'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    backendStatus === 'connected'
                      ? 'bg-emerald-600'
                      : backendStatus === 'offline'
                        ? 'bg-red-600'
                        : 'bg-slate-400'
                  }`}
                />
                {backendStatus === 'connected'
                  ? 'FastAPI + Hindsight Connected'
                  : backendStatus === 'offline'
                    ? 'Backend Offline (Start uvicorn on :8000)'
                    : 'Checking API...'}
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 py-6">
          <div className="mx-auto max-w-[1440px]">
            {activePage === 'upload-review' && (
              <UploadReviewPage
                selectedInvoiceId={selectedInvoiceId}
                onSelectInvoiceId={setSelectedInvoiceId}
              />
            )}
            {activePage === 'suppliers' && <SuppliersPage onOpenInvoice={handleOpenInvoice} />}
            {activePage === 'memory-center' && <MemoryCenterPage />}
          </div>
        </main>
      </div>
    </div>
  )
}

export default App
