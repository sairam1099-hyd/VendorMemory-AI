import {
  AlertTriangle,
  BrainCircuit,
  Building2,
  CheckSquare,
  FileSpreadsheet,
  FileUp,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react'
import { NavPage } from '../types/api'

interface SidebarProps {
  activePage: NavPage
  onSelectPage: (page: NavPage) => void
  reviewerName: string
  mobileOpen: boolean
  onCloseMobile: () => void
}

const NAV_ITEMS: Array<{ id: NavPage; label: string; description: string; icon: typeof FileUp }> = [
  { id: 'dashboard', label: 'Dashboard', description: 'KPIs by currency', icon: LayoutDashboard },
  { id: 'upload-review', label: 'Upload & Review', description: 'Extract, compare, decide', icon: FileUp },
  { id: 'approvals', label: 'Approvals Queue', description: 'Items awaiting action', icon: CheckSquare },
  { id: 'invoices', label: 'Invoices', description: 'All stored invoices', icon: FileSpreadsheet },
  { id: 'alerts', label: 'Alerts', description: 'Active risk flags', icon: AlertTriangle },
  { id: 'suppliers', label: 'Suppliers', description: 'Profiles & verified facts', icon: Building2 },
  { id: 'memory-center', label: 'Memory Center', description: 'Retain, recall, reflect', icon: BrainCircuit },
  { id: 'settings', label: 'Settings', description: 'Health & thresholds', icon: Settings },
]

export function Sidebar({
  activePage,
  onSelectPage,
  reviewerName,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const navContent = (
    <div className="flex h-full flex-col justify-between bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 px-4 py-5">
      <div>
        <div className="flex items-center justify-between px-2 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-tight">
                VendorMemory AI
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">AP Memory Workspace</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="mt-4 space-y-1" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const isActive = activePage === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectPage(item.id)
                  onCloseMobile()
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-start gap-3 rounded-lg px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                  isActive
                    ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-transparent'
                }`}
              >
                <Icon
                  className={`h-4 w-4 mt-0.5 shrink-0 ${
                    isActive ? 'text-teal-700 dark:text-teal-300' : 'text-slate-500 dark:text-slate-400'
                  }`}
                />
                <div>
                  <div className="text-xs font-semibold leading-tight">{item.label}</div>
                  <div
                    className={`text-[11px] mt-0.5 ${
                      isActive ? 'text-teal-700 dark:text-teal-400' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {item.description}
                  </div>
                </div>
              </button>
            )
          })}
        </nav>
      </div>

      <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
        <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Active Reviewer
          </div>
          <div className="mt-1 text-xs font-medium text-slate-900 dark:text-slate-100">{reviewerName}</div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Human-in-the-loop required
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <>
      <aside className="hidden lg:block lg:w-60 lg:shrink-0">{navContent}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/40" onClick={onCloseMobile} aria-hidden="true" />
          <div className="relative z-50 w-64 max-w-full">{navContent}</div>
        </div>
      )}
    </>
  )
}
