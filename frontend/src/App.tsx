import { useState } from 'react'
import { Menu } from 'lucide-react'
import { Sidebar } from './components/Sidebar'
import { MemoryCenterPage } from './pages/MemoryCenterPage'
import { SuppliersPage } from './pages/SuppliersPage'
import { UploadReviewPage } from './pages/UploadReviewPage'
import { NavPage, PreviewUiState } from './types/preview'

const PAGE_META: Record<NavPage, { title: string; subtitle: string }> = {
  'upload-review': {
    title: 'Upload & Review Invoice',
    subtitle: 'Compare extracted invoice fields against Hindsight supplier memory and decide safely.',
  },
  suppliers: {
    title: 'Suppliers & Verified History',
    subtitle: 'Directory of supplier baselines, masked bank accounts, and retained Hindsight facts.',
  },
  'memory-center': {
    title: 'Memory Center',
    subtitle: 'Audit timeline of Hindsight Retain and Recall calls with strict 4-zone evidence separation.',
  },
}

export function App() {
  const [activePage, setActivePage] = useState<NavPage>('upload-review')
  const [uiState, setUiState] = useState<PreviewUiState>('ready')
  const [mobileOpen, setMobileOpen] = useState(false)

  const meta = PAGE_META[activePage]

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-sm px-4 sm:px-6 py-3.5">
          <div className="mx-auto max-w-[1440px] flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg font-semibold text-slate-900">{meta.title}</h1>
                  <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                    SAMPLE DATA PREVIEW
                  </span>
                </div>
                <p className="text-xs text-slate-500">{meta.subtitle}</p>
              </div>
            </div>

            {/* Preview State Inspector */}
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <span className="text-[11px] font-medium text-slate-500">Preview State:</span>
              <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5">
                {(['ready', 'loading', 'empty', 'error'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setUiState(st)}
                    className={`rounded px-2.5 py-1 text-[11px] font-medium capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                      uiState === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 px-4 sm:px-6 py-6">
          <div className="mx-auto max-w-[1440px]">
            {activePage === 'upload-review' && (
              <UploadReviewPage uiState={uiState} onResetState={() => setUiState('ready')} />
            )}
            {activePage === 'suppliers' && (
              <SuppliersPage uiState={uiState} onResetState={() => setUiState('ready')} />
            )}
            {activePage === 'memory-center' && (
              <MemoryCenterPage uiState={uiState} onResetState={() => setUiState('ready')} />
            )}
          </div>
        </main>
      </div>
    </div>
  )
}

export default App
