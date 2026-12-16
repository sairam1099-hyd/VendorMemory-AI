import { Brain, Cpu } from 'lucide-react'

interface MemorySwitchProps {
  memoryEnabled: boolean
  disabled?: boolean
  onToggle: (enabled: boolean) => void
}

export function MemorySwitch({ memoryEnabled, disabled = false, onToggle }: MemorySwitchProps) {
  return (
    <div
      className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1"
      role="group"
      aria-label="Hindsight Memory Mode"
    >
      <button
        type="button"
        disabled={disabled}
        aria-pressed={!memoryEnabled}
        onClick={() => onToggle(false)}
        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
          !memoryEnabled
            ? 'bg-white text-slate-900 shadow-sm border border-slate-200'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <Cpu className="h-3.5 w-3.5" />
        Memory OFF
      </button>
      <button
        type="button"
        disabled={disabled}
        aria-pressed={memoryEnabled}
        onClick={() => onToggle(true)}
        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
          memoryEnabled
            ? 'bg-teal-700 text-white shadow-sm'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <Brain className="h-3.5 w-3.5" />
        Memory ON
      </button>
    </div>
  )
}
