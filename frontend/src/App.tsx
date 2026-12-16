import { useEffect, useState } from 'react'
import { Menu, Moon, Sun } from 'lucide-react'
import { Sidebar } from './components/Sidebar'
import { AlertsPage } from './pages/AlertsPage'
import { ApprovalsPage } from './pages/ApprovalsPage'
import { DashboardPage } from './pages/DashboardPage'
import { InvoicesPage } from './pages/InvoicesPage'
import { MemoryCenterPage } from './pages/MemoryCenterPage'
import { SettingsPage } from './pages/SettingsPage'
import { SuppliersPage } from './pages/SuppliersPage'
import { UploadReviewPage } from './pages/UploadReviewPage'
import { getHealth } from './services/api'
import { NavPage } from './types/api'

const PAGE_META: Record<NavPage, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Accounts Payable Dashboard',
    subtitle: 'Overview of invoice volumes by currency, review queue, and Hindsight memory activity.',
  },
  'upload-review': {
    title: 'Upload & Review Invoice',
    subtitle: 'Extract PDF fields, compare against Hindsight supplier memory, and record human decisions.',
  },
  approvals: {
    title: 'Approvals Queue',
    subtitle: 'Invoices awaiting human review or independent out-of-band verification.',
  },
  invoices: {
    title: 'All Invoices',
    subtitle: 'Searchable ledger of uploaded and seeded supplier invoices.',
  },
  alerts: {
    title: 'Active Alerts',
    subtitle: 'Deterministic checks flagged across unfinalized invoices.',
  },
  suppliers: {
    title: 'Suppliers & Verified History',
    subtitle: 'SQLite supplier baselines paired with live Vectorize Hindsight memory recall.',
  },
  'memory-center': {
    title: 'Memory Center',
    subtitle: 'Timeline of real Hindsight Retain, Recall, and Reflect operations.',
  },
  settings: {
    title: 'Settings & System Health',
    subtitle: 'Service connectivity, configured rule thresholds, and demo reset controls.',
  },
}

export function App() {
  const [activePage, setActivePage] = useState<NavPage>('upload-review')
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<number | null>(null)
  const [reviewerName, setReviewerName] = useState('Priya Nair (AP Lead)')
  const [ocrAvailable, setOcrAvailable] = useState(false)
  const [backendStatus, setBackendStatus] = useState<'checking' | 'connected' | 'offline'>('checking')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('vm-dark-mode') === 'true'
    } catch {
      return false
    }
  })

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode)
    try {
      localStorage.setItem('vm-dark-mode', String(darkMode))
    } catch {
      // ignore storage errors
    }
  }, [darkMode])

  useEffect(() => {
    getHealth()
      .then((h) => {
        setReviewerName(h.reviewer)
        setOcrAvailable(h.ocr_available)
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
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-150">
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        reviewerName={reviewerName}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm px-4 sm:px-6 py-3.5">
          <div className="mx-auto max-w-[1440px] flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation"
                className="lg:hidden rounded-md border border-slate-200 dark:border-slate-700 p-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div>
                <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{meta.title}</h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">{meta.subtitle}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                {darkMode ? 'Light' : 'Dark'}
              </button>

              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-medium ${
                  backendStatus === 'connected'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : backendStatus === 'offline'
                      ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300'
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
            {activePage === 'dashboard' && (
              <DashboardPage
                onOpenInvoice={handleOpenInvoice}
                onNavigateUpload={() => setActivePage('upload-review')}
              />
            )}
            {activePage === 'upload-review' && (
              <UploadReviewPage
                selectedInvoiceId={selectedInvoiceId}
                onSelectInvoiceId={setSelectedInvoiceId}
                ocrAvailable={ocrAvailable}
              />
            )}
            {activePage === 'approvals' && <ApprovalsPage onOpenInvoice={handleOpenInvoice} />}
            {activePage === 'invoices' && <InvoicesPage onOpenInvoice={handleOpenInvoice} />}
            {activePage === 'alerts' && <AlertsPage onOpenInvoice={handleOpenInvoice} />}
            {activePage === 'suppliers' && <SuppliersPage onOpenInvoice={handleOpenInvoice} />}
            {activePage === 'memory-center' && <MemoryCenterPage />}
            {activePage === 'settings' && <SettingsPage />}
          </div>
        </main>
      </div>
    </div>
  )
}

export default App
