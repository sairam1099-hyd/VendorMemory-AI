# VendorMemory AI — One-Page Design System

> **Note:** The external `ui-ux-pro-max-skill` package is not available in the local skill catalog, so its fintech/SaaS design intelligence principles (Swiss-clean light palette, tabular figures, WCAG 4.5:1 contrast, audit-grade component hierarchy) have been applied directly here.

## 1. Visual Direction & Guardrails
- **Tone:** Calm, authoritative, audit-ready Accounts Payable workspace.
- **Theme:** Light mode only for P0 (dark mode deferred to P2).
- **Strict Exclusions:** No purple/pink gradients, no heavy glassmorphism, no emoji icons (Lucide outline icons only), no decorative clutter.

## 2. Color Tokens
| Role | Hex | Tailwind Class | Usage |
| :--- | :--- | :--- | :--- |
| Canvas Background | `#F8FAFC` | `bg-slate-50` | App shell background |
| Surface / Card | `#FFFFFF` | `bg-white` | Panels, tables, forms |
| Subtle Surface | `#F1F5F9` | `bg-slate-100` | Evidence blocks, table headers, read-only fields |
| Border / Hairline | `#E2E8F0` | `border-slate-200` | Card & table dividers |
| Primary Text | `#0F172A` | `text-slate-900` | Headings, primary amounts, supplier names |
| Secondary Text | `#475569` | `text-slate-600` | Labels, explanations, metadata |
| Muted Text | `#64748B` | `text-slate-500` | Timestamps, helper captions |
| Primary Accent (Teal) | `#0F766E` | `bg-teal-700` / `text-teal-700` | Primary CTAs, active nav, Memory ON state |
| Info / Secondary Accent | `#0369A1` | `bg-sky-700` / `text-sky-700` | Info badges, Memory Recall tags |
| Success | `#047857` / `#ECFDF5` | `text-emerald-700` / `bg-emerald-50` | Approved, verified, retained |
| Warning | `#B45309` / `#FFFBEB` | `text-amber-700` / `bg-amber-50` | Deviations, missing fields, review needed |
| Critical | `#B91C1C` / `#FEF2F2` | `text-red-700` / `bg-red-50` | Bank change, verification required, duplicate |

## 3. Typography
- **UI Sans:** `Inter`, system-ui, `-apple-system`, sans-serif.
- **Monospace:** `JetBrains Mono`, ui-monospace, monospace (invoice numbers, bank last-4, hashes, timestamps).
- **Numerical Alignment:** Apply `tabular-nums` (`font-variant-numeric: tabular-nums`) on all currency amounts, quantities, counts, and table columns so decimals align vertically.
- **Scale:** Page Title `20px / 600`, Section Heading `15px / 600`, Body `14px / 400`, Table / Label `13px / 500`, Badge / Micro `12px / 500`.

## 4. Layout & Spacing
- **Grid:** Fixed left sidebar (`240px` desktop, collapsible drawer on mobile) + fluid main area (`max-w-[1440px]`, `24px` outer padding, `16px`–`24px` card gaps).
- **8px Base Rhythm:** `p-4` (`16px`), `p-6` (`24px`), `gap-4` (`16px`), `rounded-lg` (`8px`) on cards, `rounded-md` (`6px`) on inputs/buttons.
- **Upload & Review Split:** Two-column workspace on desktop (`7/12` editable extracted fields & line items + PDF preview toggle; `5/12` sticky analysis, Memory ON/OFF switch, alerts, evidence, and human decision controls).

## 5. Core Components
- **Memory ON/OFF Switch:** Prominent segmented pill in the Analysis header (`Memory: OFF` slate vs `Memory: ON — Hindsight Active` teal) with instant visible delta in recalled context, exception limits, and AI recommendation.
- **Alert Card:** Left border stripe (`3px`) by severity (`sky-600` Info, `amber-500` Warning, `red-600` Critical), title + category badge, side-by-side `Current` vs `Previous Verified` values, verifiable `Evidence` line, and `Recommended Action`.
- **Four-Zone Memory Separation (Memory Center & Review):** Clearly distinct cards/labels for:
  1. `New Invoice Data` (untrusted document input)
  2. `Recalled Memory` (Hindsight facts with source, date, status)
  3. `AI Explanation` (grounded synthesis; never decides checks)
  4. `Human Outcome` (reviewer decision, reason, verification method, retain status)
- **Editable Field Inputs:** Explicit `null` badge ("Missing — Review Required") when not extracted; never silently defaulted.

## 6. States & Accessibility
- **Required States:** Every page and panel supports **Loading** (skeleton rows/spinner), **Empty** (clear guidance + primary action), **Success** (inline confirmation with timestamp/status), and **Error** (actionable retry button, e.g., Hindsight retain retry).
- **Keyboard & Focus:** Semantic `<button>`, `<input>`, `<label>`, `aria-pressed` on Memory switch, `focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2` on all interactive controls.
