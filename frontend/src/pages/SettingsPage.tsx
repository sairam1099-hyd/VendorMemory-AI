import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, RefreshCw, XCircle } from 'lucide-react'
import { StatePlaceholder } from '../components/StatePlaceholder'
import { getHealth, resetAndSeedDemo } from '../services/api'
import { HealthResponse } from '../types/api'

export function SettingsPage() {
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [resetting, setResetting] = useState(false)
  const [resetNotice, setResetNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const h = await getHealth()
      setHealth(h)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to fetch service health.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const handleDemoReset = async () => {
    setResetting(true)
    setResetNotice(null)
    setErrorMsg(null)
    try {
      const res = await resetAndSeedDemo()
      setResetNotice(res.message)
      await load()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Demo reset failed.')
    } finally {
      setResetting(false)
    }
  }

  if (loading) {
    return (
      <StatePlaceholder
        state="loading"
        title="Checking service health..."
        message="Inspecting SQLite, Hindsight Cloud configuration, and LLM providers."
      />
    )
  }

  if (errorMsg && !health) {
    return (
      <StatePlaceholder
        state="error"
        title="Could not reach backend health endpoint"
        message={errorMsg}
        onAction={() => void load()}
        actionLabel="Retry"
      />
    )
  }

  return (
    <div className="space-y-5">
      {errorMsg && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
          {errorMsg}
        </div>
      )}
      {resetNotice && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
          {resetNotice}
        </div>
      )}

      {health && (
        <>
          <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 pb-3 border-b border-slate-200 dark:border-slate-800">
              Service Health & Provider Configuration (No Secret Keys Shown)
            </h2>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              <ServiceRow label="SQLite Database" ok={health.sqlite_connected} detail="Local persistence" />
              <ServiceRow
                label="Vectorize Hindsight Cloud"
                ok={health.hindsight_configured}
                detail={`${health.hindsight_base_url} (prefix: ${health.hindsight_bank_prefix})`}
              />
              <ServiceRow
                label="Primary LLM (Google AI Studio)"
                ok={health.gemini_configured}
                detail={health.gemini_model}
              />
              <ServiceRow
                label="Backup LLM (Z.ai)"
                ok={health.zai_configured}
                detail={health.zai_configured ? health.zai_model : 'Not configured (optional)'}
              />
              <ServiceRow
                label="Image OCR (Tesseract)"
                ok={health.ocr_available}
                detail={
                  health.ocr_available
                    ? 'Tesseract binary detected (PNG/JPG enabled)'
                    : 'Tesseract binary not installed on host — image upload hidden'
                }
              />
              <ServiceRow label="Active Reviewer" ok={true} detail={health.reviewer} />
            </div>
          </section>

          <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 pb-3 border-b border-slate-200 dark:border-slate-800">
              Deterministic Rule Thresholds (thresholds.py)
            </h2>
            <dl className="mt-4 grid grid-cols-2 md:grid-cols-3 gap-3 text-xs">
              <ThresholdItem
                label="Amount Median Deviation"
                value={`>${health.thresholds.amount_deviation_pct}% (min ${health.thresholds.amount_min_history} approved)`}
              />
              <ThresholdItem
                label="Billing Frequency Gap"
                value={`>${health.thresholds.frequency_deviation_pct}% (min ${health.thresholds.frequency_min_history} approved)`}
              />
              <ThresholdItem label="Arithmetic Tolerance" value={`±${health.thresholds.arithmetic_tolerance}`} />
              <ThresholdItem label="Max Upload Size" value={`${health.thresholds.max_upload_mb} MB`} />
            </dl>
          </section>

          <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Demo Environment Reset & Re-Seed
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Clears ONLY this project&apos;s demo SQLite DB, uploaded demo PDFs, and Hindsight banks matching{' '}
                <span className="font-mono">{health.hindsight_bank_prefix}__*</span>, then seeds Scenarios A–F
                baseline.
              </p>
            </div>
            <button
              type="button"
              disabled={resetting}
              onClick={() => void handleDemoReset()}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${resetting ? 'animate-spin' : ''}`} />
              {resetting ? 'Resetting & Seeding...' : 'Reset & Seed Demo Data'}
            </button>
          </section>
        </>
      )}
    </div>
  )
}

function ServiceRow({ label, ok, detail }: { label: string; ok: boolean; detail: string }) {
  return (
    <div className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-slate-900 dark:text-slate-100">{label}</span>
        {ok ? (
          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Ready
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium">
            <XCircle className="h-3.5 w-3.5" />
            Unavailable
          </span>
        )}
      </div>
      <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 break-all">{detail}</div>
    </div>
  )
}

function ThresholdItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-slate-200 dark:border-slate-700 p-3">
      <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="mt-1 font-mono font-semibold text-slate-900 dark:text-slate-100">{value}</dd>
    </div>
  )
}
