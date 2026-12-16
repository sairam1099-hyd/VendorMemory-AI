import { AlertTriangle, Inbox, Loader2, RefreshCw } from 'lucide-react'
import { PreviewUiState } from '../types/preview'

interface StatePlaceholderProps {
  state: Exclude<PreviewUiState, 'ready'>
  title: string
  message: string
  onAction?: () => void
  actionLabel?: string
}

export function StatePlaceholder({ state, title, message, onAction, actionLabel }: StatePlaceholderProps) {
  if (state === 'loading') {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-8" role="status" aria-live="polite">
        <div className="flex items-center gap-3 text-slate-700">
          <Loader2 className="h-5 w-5 animate-spin text-teal-700" />
          <div className="text-sm font-medium">{title}</div>
        </div>
        <p className="mt-2 text-sm text-slate-500">{message}</p>
        <div className="mt-6 space-y-3">
          <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200" />
          <div className="h-4 w-1/2 animate-pulse rounded bg-slate-200" />
          <div className="h-20 w-full animate-pulse rounded bg-slate-100" />
        </div>
      </div>
    )
  }

  if (state === 'error') {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50/60 p-6" role="alert">
        <div className="flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-red-700 shrink-0 mt-0.5" />
          <div className="flex-1">
            <h3 className="text-sm font-semibold text-red-900">{title}</h3>
            <p className="mt-1 text-sm text-red-800">{message}</p>
            {onAction && (
              <button
                type="button"
                onClick={onAction}
                className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {actionLabel ?? 'Retry Operation'}
              </button>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center">
      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500">
        <Inbox className="h-5 w-5" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">{message}</p>
      {onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex items-center rounded-md bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
        >
          {actionLabel ?? 'Load Sample Data'}
        </button>
      )}
    </div>
  )
}
