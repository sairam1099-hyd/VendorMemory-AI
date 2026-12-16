# VendorMemory AI — Build Progress

## Status Summary
- **Current Phase:** P0, P1, and P2 Complete & Verified
- **Last Updated:** 2026-12-16

## Completed
- **P0 (Core AP Memory Loop):**
  - PDF text extraction (PyMuPDF), bank account regex extraction + HMAC-SHA256 hashing + masking before LLM/Hindsight.
  - Gemini Flash-Lite (`gemini-3.5-flash-lite` + `gemini-3.1-flash-lite-preview` failover) structured Pydantic JSON extraction & grounded explanations, plus Z.ai GLM Flash backup path.
  - Isolated per-supplier Vectorize Hindsight Cloud memory banks (`retain`, `recall`, `reflect`, `delete_bank`).
  - Deterministic check engine (`backend/app/services/checks.py` + `core/thresholds.py`) with Memory OFF vs Memory ON delta.
  - Human review workflow (`Pending Review`, `Verification Required`, `More Information Required`, `Approved`, `Rejected`), Critical bank-change verification lock, exception cap recording & recall.
  - Real backend-connected UI pages: **Upload & Review**, **Suppliers**, **Memory Center**.
  - Unified CLI seed/reset script (`backend/seed_demo.py`) generating 8 synthetic PDFs in `sample_invoices/` and seeding SQLite + real Hindsight Cloud.
- **P1 (Operational Workspace):**
  - **Dashboard** (`GET /api/dashboard` — strictly separated per-currency totals), **All Invoices**, **Approvals Queue**, **Alerts**, **Settings** (health, thresholds, safe demo reset), and **Hindsight Reflect** (`POST /api/memory/reflect`).
  - **Image OCR Note:** `tesseract.exe` is not installed on this Windows host, so `/api/health` reports `ocr_available: false` and the UI hides image upload (PDF-only, no dead buttons). `Dockerfile` installs `tesseract-ocr` for containerized deployment, and `pdf_extractor.py` activates `pytesseract` automatically once Tesseract is installed.
- **P2 (Polish & Deployment Prep):**
  - Recharts bar charts on Dashboard (strictly separated per currency + status count breakdown).
  - Dark mode toggle persisted in `localStorage`, plus subtle `vm-fade-in` transitions respecting `prefers-reduced-motion`.
  - Deployment preparation: `Dockerfile`, `docker-compose.yml`, optional server-side `SHARED_ACCESS_PASSWORD` middleware, `docs/DEMO_SCRIPT.md`, and complete `README.md`.

## Verification Results
- `tests/test_checks_and_security.py` + `tests/test_api_workflow.py`: **9/9 passed** after P1/P2 changes.
- `tests/test_scenarios_a_to_f_e2e.py` (live Hindsight Cloud + Gemini Flash-Lite + PyMuPDF + simulated restart): **passed** across Scenarios A–F during P0 verification (`9/9` suite passed).
- `frontend`: `tsc -b && vite build` passed with 0 errors.
- `backend/seed_demo.py --reset`: passed and seeded SQLite + Hindsight demo banks.
