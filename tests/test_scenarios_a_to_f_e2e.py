"""End-to-end P0 verification for Scenarios A through F using real PDFs, SQLite,
Gemini Flash-Lite extraction, and real Vectorize Hindsight Cloud retain & recall.
"""

import os
import sys
import uuid
from pathlib import Path

import pytest
from dotenv import load_dotenv
from fastapi.testclient import TestClient

ROOT_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT_DIR / "backend"))

from app.core.config import Settings, get_settings
from app.core.security import hash_bank_account, sha256_bytes
from app.database.db import get_connection, init_db
from app.main import create_app
from app.services.checks import normalize_supplier_name
from app.services.hindsight_service import delete_supplier_bank, retain_fact, supplier_bank_id


def _upload_pdf(client: TestClient, pdf_path: Path):
    with pdf_path.open("rb") as f:
        return client.post(
            "/api/invoices/upload",
            files={"file": (pdf_path.name, f, "application/pdf")},
        )


def test_scenarios_a_to_f_real_e2e(tmp_path: Path) -> None:
    load_dotenv(ROOT_DIR / ".env")
    hindsight_key = os.getenv("HINDSIGHT_API_KEY", "").strip()
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not hindsight_key or not gemini_key:
        pytest.skip("HINDSIGHT_API_KEY and GEMINI_API_KEY required for live E2E test")

    run_prefix = f"vendormemory-e2e-{uuid.uuid4().hex[:8]}"
    db_path = str(tmp_path / "e2e.db")
    upload_dir = str(tmp_path / "uploads")
    test_settings = Settings(
        hindsight_api_key=hindsight_key,
        hindsight_base_url=os.getenv("HINDSIGHT_BASE_URL", "https://api.hindsight.vectorize.io"),
        hindsight_bank_prefix=run_prefix,
        gemini_api_key=gemini_key,
        gemini_model=os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite"),
        zai_api_key=os.getenv("ZAI_API_KEY", ""),
        bank_hash_secret="e2e-test-secret",
        database_path=db_path,
        upload_dir=upload_dir,
    )
    test_settings.ensure_directories()
    init_db(db_path)

    # Seed baseline history for ABC Technologies & Sharma Traders in isolated E2E banks
    conn = get_connection(db_path)
    abc_bank = supplier_bank_id(test_settings, "abc-technologies")
    sharma_bank = supplier_bank_id(test_settings, "sharma-traders")
    kiran_bank = supplier_bank_id(test_settings, "kiran-print-works")

    try:
        abc_hash = hash_bank_account("551122337732", test_settings.bank_hash_secret)
        cur_abc = conn.execute(
            """
            INSERT INTO suppliers (
                name, normalized_name, hindsight_bank_id,
                verified_terms, verified_currency, verified_bank_last4, verified_bank_hash
            ) VALUES ('ABC Technologies', 'abc-technologies', ?, 'Net 30', 'INR', '7732', ?)
            """,
            (abc_bank, abc_hash),
        )
        abc_id = int(cur_abc.lastrowid)
        for inv_no, dt, amt in [("ABC-8645", "2026-09-20", 25000.0), ("ABC-8712", "2026-10-21", 28000.0), ("ABC-8790", "2026-11-20", 26500.0)]:
            conn.execute(
                """
                INSERT INTO invoices (
                    supplier_id, supplier_name_raw, invoice_number, invoice_date, due_date,
                    currency, payment_terms, total_amount, bank_last4, bank_hash,
                    file_name, file_path, file_hash, status, is_exception
                ) VALUES (?, 'ABC Technologies', ?, ?, ?, 'INR', 'Net 30', ?, '7732', ?, ?, ?, ?, 'Approved', 0)
                """,
                (abc_id, inv_no, dt, dt, amt, abc_hash, f"{inv_no}.pdf", f"{inv_no}.pdf", sha256_bytes(inv_no.encode())),
            )
        ok, err = retain_fact(
            test_settings,
            abc_bank,
            "APPROVED_BASELINE | ABC Technologies approved invoices 25000, 28000, 26500 INR on Net 30, bank ending 7732.",
            ["seed"],
            {"status": "approved_normal"},
        )
        assert ok, f"Failed to seed ABC Hindsight bank: {err}"

        sharma_hash = hash_bank_account("778899004821", test_settings.bank_hash_secret)
        cur_sharma = conn.execute(
            """
            INSERT INTO suppliers (
                name, normalized_name, hindsight_bank_id,
                verified_terms, verified_currency, verified_bank_last4, verified_bank_hash
            ) VALUES ('Sharma Traders', 'sharma-traders', ?, 'Net 30', 'INR', '4821', ?)
            """,
            (sharma_bank, sharma_hash),
        )
        sharma_id = int(cur_sharma.lastrowid)
        for inv_no, dt in [("ST-70", "2026-09-15"), ("ST-82", "2026-10-15"), ("ST-95", "2026-11-15")]:
            conn.execute(
                """
                INSERT INTO invoices (
                    supplier_id, supplier_name_raw, invoice_number, invoice_date, due_date,
                    currency, payment_terms, total_amount, bank_last4, bank_hash,
                    file_name, file_path, file_hash, status, is_exception
                ) VALUES (?, 'Sharma Traders', ?, ?, ?, 'INR', 'Net 30', 18000.0, '4821', ?, ?, ?, ?, 'Approved', 0)
                """,
                (sharma_id, inv_no, dt, dt, sharma_hash, f"{inv_no}.pdf", f"{inv_no}.pdf", sha256_bytes(inv_no.encode())),
            )
        ok, err = retain_fact(
            test_settings,
            sharma_bank,
            "APPROVED_BASELINE | Sharma Traders median 18000 INR on Net 30, bank ending 4821.",
            ["seed"],
            {"status": "approved_normal"},
        )
        assert ok, f"Failed to seed Sharma Hindsight bank: {err}"
        conn.commit()
        conn.close()

        app = create_app()
        app.dependency_overrides[get_settings] = lambda: test_settings
        client = TestClient(app)
        pdfs = ROOT_DIR / "sample_invoices"

        # --- SCENARIO A: ABC Immediate (flag terms only, NOT amount) ---
        print("\n[E2E] Uploading Scenario A...", flush=True)
        resp_a = _upload_pdf(client, pdfs / "scenario_a_abc_immediate.pdf")
        assert resp_a.status_code == 200, resp_a.text
        data_a = resp_a.json()
        cats_a = {a["category"] for a in data_a["alerts"]}
        assert "Payment Terms" in cats_a
        assert "Amount Deviation" not in cats_a

        # Check Memory OFF vs ON delta on Scenario A
        off_a = client.post(f"/api/invoices/{data_a['invoice']['id']}/analyze", json={"memory_enabled": False}).json()
        assert all(a["category"] != "Payment Terms" for a in off_a["alerts"])
        assert off_a["recalled_facts"] == []

        # --- SCENARIO B: Bank account change -> Critical + Verification Required ---
        print("[E2E] Uploading Scenario B...", flush=True)
        resp_b = _upload_pdf(client, pdfs / "scenario_b_abc_bank_change.pdf")
        assert resp_b.status_code == 200, resp_b.text
        data_b = resp_b.json()
        assert data_b["approval_blocked"] is True
        assert data_b["invoice"]["status"] == "Verification Required"
        assert any(a["severity"] == "Critical" and a["category"] == "Bank Account Change" for a in data_b["alerts"])

        # --- SCENARIO C: Exact duplicate blocked (409) & Repeated invoice number flagged ---
        dup_resp = _upload_pdf(client, pdfs / "scenario_a_abc_immediate.pdf")
        assert dup_resp.status_code == 409

        resp_c = _upload_pdf(client, pdfs / "scenario_c_abc_repeated_number.pdf")
        assert resp_c.status_code == 200, resp_c.text
        assert any(a["category"] == "Duplicate Check" for a in resp_c.json()["alerts"])

        # --- SCENARIO D: New supplier -> "Insufficient supplier history to establish a normal pattern" ---
        resp_d = _upload_pdf(client, pdfs / "scenario_d_new_supplier.pdf")
        assert resp_d.status_code == 200, resp_d.text
        assert any(
            "Insufficient supplier history to establish a normal pattern" in a["title"]
            for a in resp_d.json()["alerts"]
        )

        # --- SCENARIO E: Reviewer verifies ABC now uses Net 15 -> next Net 15 invoice NOT flagged ---
        print("[E2E] Running Scenario E...", flush=True)
        chg = client.post(
            f"/api/suppliers/{abc_id}/verified-change",
            json={
                "field_name": "verified_terms",
                "new_value": "Net 15",
                "verification_method": "Verified vendor email confirmation",
            },
        )
        assert chg.status_code == 200, chg.text
        assert chg.json()["retain_status"] == "success"

        resp_e = _upload_pdf(client, pdfs / "scenario_e_abc_net15.pdf")
        assert resp_e.status_code == 200, resp_e.text
        assert all(a["category"] != "Payment Terms" for a in resp_e.json()["alerts"])

        # --- SCENARIO F: Main Demo (Sharma Traders Freight Exception) ---
        print("[E2E] Running Scenario F...", flush=True)
        # F1: 22,500 total (4,500 freight) -> flagged, then reviewer approves exception up to 5,000
        resp_f1 = _upload_pdf(client, pdfs / "scenario_f1_sharma_freight_4500.pdf")
        assert resp_f1.status_code == 200, resp_f1.text
        f1_id = resp_f1.json()["invoice"]["id"]
        assert any(a["category"] == "Amount Deviation" for a in resp_f1.json()["alerts"])

        dec_f1 = client.post(
            f"/api/invoices/{f1_id}/decision",
            json={
                "decision": "approve_exception",
                "charge_type": "freight",
                "max_approved_amount": 5000.0,
                "reason": "freight billed separately, approved up to ₹5,000",
            },
        )
        assert dec_f1.status_code == 200, dec_f1.text
        assert dec_f1.json()["retain_status"] == "success"

        # Simulate app restart by creating a fresh FastAPI instance reading same SQLite + Hindsight Cloud
        restarted_app = create_app()
        restarted_app.dependency_overrides[get_settings] = lambda: test_settings
        restarted_client = TestClient(restarted_app)

        # F2: 22,800 total (4,800 freight) -> still flagged for amount, AND Hindsight recalls cap & matches!
        resp_f2 = _upload_pdf(restarted_client, pdfs / "scenario_f2_sharma_freight_4800.pdf")
        assert resp_f2.status_code == 200, resp_f2.text
        cats_f2 = {a["category"] for a in resp_f2.json()["alerts"]}
        assert "Amount Deviation" in cats_f2
        assert "Exception Limit Match" in cats_f2

        # F3: 30,000 total (12,000 freight) -> outside recalled 5,000 limit!
        resp_f3 = _upload_pdf(restarted_client, pdfs / "scenario_f3_sharma_freight_12000.pdf")
        assert resp_f3.status_code == 200, resp_f3.text
        cats_f3 = {a["category"] for a in resp_f3.json()["alerts"]}
        assert "Exception Limit Exceeded" in cats_f3
    finally:
        for bank in (abc_bank, sharma_bank, kiran_bank):
            try:
                delete_supplier_bank(test_settings, bank)
            except Exception:
                pass
