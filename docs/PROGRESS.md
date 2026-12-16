# VendorMemory AI — Build Progress

## Status Summary
- **Current Phase:** Phase 1 — Design System, Clickable UI/UX Preview & Backend Foundation (Paused at UI/UX Design Approval Gate + Waiting for API Keys)
- **Last Updated:** 2026-12-16

## Note on Resume Check
- Inspected `c:\Users\T.Sai Ram\Downloads\VendorMemory-AI` at session start: directory was empty (`docs/PROGRESS.md` and `.git` did not exist yet).
- Initialized Git repository, project structure, configuration templates, documentation, P0 UI/UX preview, and backend foundation.

## Completed
- [x] Researched official Hindsight Python SDK (`hindsight-client==1.3.2` installed and method signatures inspected: `retain`, `recall`, `reflect`, `delete_bank`).
- [x] Researched current Google AI Studio Flash-Lite (`gemini-3.5-flash-lite` / `gemini-3.1-flash-lite`) and Z.ai GLM Flash (`glm-4.5-flash` / `glm-5.3-flash`) endpoints and JSON modes.
- [x] Created `.gitignore`, `.env.example`, `README.md`, `docs/BAND_SETUP.md`, `docs/DESIGN_SYSTEM.md`, and `docs/PROGRESS.md`.
- [x] Built clickable P0 UI/UX preview (`frontend/src/`) covering Upload & Review (with Memory OFF/ON switch, editable fields, line items, and human review actions), Suppliers, Memory Center, and Ready/Loading/Empty/Error states. Verified `tsc -b && vite build` passes cleanly.
- [x] Built backend core foundation: `config.py`, `thresholds.py`, `security.py` (bank extraction, HMAC-SHA256 hashing, masking), `database/db.py` (SQLite schema), `schemas/invoice.py`, `services/checks.py`, and `scripts/verify_connections.py`.
- [x] Ran `pytest -v tests/test_checks_and_security.py` — 5/5 unit tests passed.

## Decisions Recorded
- **UI/UX Design Reference:** `ui-ux-pro-max-skill` is not in the local marketplace catalog, so its Finance SaaS guidelines (light Swiss palette `#F8FAFC`/`#0F172A`, teal accent `#0F766E`, tabular numerals, high-contrast semantic alerts) were applied manually in `docs/DESIGN_SYSTEM.md`.
- **Thresholds Config:** Centralized all deterministic check thresholds (20% amount median deviation, 50% billing frequency gap deviation, min 3 approved non-exception invoices, 10 MB upload limit) in `backend/app/core/thresholds.py`.
- **Hindsight Isolation:** One memory bank per normalized supplier under `HINDSIGHT_BANK_PREFIX` (e.g., `vendormemory-demo__abc-technologies`) so reset only removes demo banks with that prefix.

## Waiting On User (Stop Gate)
1. **UI/UX Design Approval (Section 10):** Review the clickable preview at `http://localhost:5173`.
2. **API Keys in `.env`:** Copy `.env.example` to `.env` and fill in:
   - `HINDSIGHT_API_KEY` (Vectorize Hindsight Cloud)
   - `GEMINI_API_KEY` (Google AI Studio)
   - `ZAI_API_KEY` (optional Z.ai backup key)

## Exact Next Step
1. Apply any UI/UX design feedback until approved.
2. Once `.env` keys are provided, run `.venv\Scripts\python.exe scripts\verify_connections.py` to test live Hindsight retain/recall, supplier bank isolation, and Gemini/Z.ai JSON extraction.
3. Complete Phase 3–5 backend routes, PyMuPDF extraction, LLM JSON extraction + fallback, Scenarios A–F PDFs + seed/reset script, wire the frontend to FastAPI, and run end-to-end tests.
