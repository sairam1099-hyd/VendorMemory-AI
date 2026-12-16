# VendorMemory AI

An Accounts Payable review assistant powered by **Vectorize Hindsight** that remembers verified supplier history and past human review decisions, flags unusual invoice changes with deterministic rules, and explains them clearly to finance staff.

> **Safety Rule:** VendorMemory AI never pays invoices, transfers funds, or connects to bank accounts. All check results are decided deterministically in code; the LLM only extracts masked fields and explains evidence.

---

## How Hindsight Memory Is Used

1. **Isolated Per-Supplier Memory Banks:** Each normalized supplier gets its own Hindsight bank (`<HINDSIGHT_BANK_PREFIX>__<normalized-supplier>`).
2. **Strict Source-of-Truth Separation:**
   - **SQLite** stores exact invoices, line items, supplier baselines, audit logs, and memory operation status (`backend/data/vendormemory.db`).
   - **Hindsight Cloud** (`hindsight-client`: `retain`, `recall`, `reflect`, `delete_bank`) stores only verified supplier facts, human review decisions (approved normal history, labelled approved exceptions with `charge_type` + `max_approved_amount` + `reason`, labelled rejected exceptions, and verified supplier changes preserving old history). Unreviewed drafts and LLM guesses are never retained.
3. **Memory ON vs OFF Switch:**
   - **Memory OFF:** Runs only current-invoice checks (missing `null` fields, line-item arithmetic, exact SHA-256 duplicate).
   - **Memory ON:** Calls Hindsight `recall` for the supplier bank, compares against verified baseline rules (20% amount median, 50% frequency gap, terms/currency, Critical bank mismatch, recalled exception cap), and generates a grounded AI explanation.
4. **Resilience & Honesty:** If Hindsight recall fails, no exception limits are applied and variance alerts remain active. Retain failures are logged in SQLite and can be retried from **Memory Center**.

---

## Project Structure

```
frontend/src/{components,pages,services,types,utils}
backend/app/{main.py,routes,services,database,schemas,core}
backend/seed_demo.py
sample_invoices/
tests/
docs/{DESIGN_SYSTEM.md,DEMO_SCRIPT.md,BAND_SETUP.md,PROGRESS.md}
```

---

## Local Setup & Run Instructions (Windows 11)

### 1. Configure `.env`
Copy `.env.example` to `.env` and fill in your keys:
- `HINDSIGHT_API_KEY` (Vectorize Hindsight Cloud)
- `GEMINI_API_KEY` (Google AI Studio — uses `gemini-3.5-flash-lite` with `gemini-3.1-flash-lite-preview` failover)
- `ZAI_API_KEY` (optional backup — GLM Flash)

### 2. Backend Setup & Seed Demo Data
```powershell
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
.venv\Scripts\python.exe backend\seed_demo.py --reset
```

### 3. Run Backend & Frontend
Terminal 1 (FastAPI on port `8000`):
```powershell
$env:PYTHONPATH = "backend"
.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Terminal 2 (React + Vite on port `5173`):
```powershell
cd frontend
npm install
npm run dev
```
Open **http://localhost:5173/** in your browser.

---

## Testing

```powershell
# Offline unit + FastAPI workflow tests
.venv\Scripts\python.exe -m pytest -v tests\test_checks_and_security.py tests\test_api_workflow.py

# Full suite including live Scenarios A-F E2E (uses .env keys)
.venv\Scripts\python.exe -m pytest -v tests

# Frontend typecheck & production build
cd frontend
npm run build
```

---

## Deployment Preparation

- **Containerized Backend:** Build with `Dockerfile` / `docker-compose.yml` (includes `tesseract-ocr` for P1 image OCR in production).
- **Online Shared-Password Gate:** Set `SHARED_ACCESS_PASSWORD` in your server environment variables (never in frontend source). When set, all `/api/*` endpoints (except `/api/health`) require the `X-Access-Password` header.
- **Static Frontend:** Deploy `frontend/dist/` (`npm run build`) to Vercel or Nginx, setting `VITE_API_BASE_URL` to your deployed FastAPI `/api` URL and `FRONTEND_ORIGIN` in backend `.env`.
