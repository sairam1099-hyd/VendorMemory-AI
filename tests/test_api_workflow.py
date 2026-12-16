"""FastAPI workflow tests (SQLite state, duplicate blocking, verification lock, and Memory ON/OFF)."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.core.security import hash_bank_account, sha256_bytes
from app.database.db import get_connection, init_db
from app.main import create_app


def _make_test_client(tmp_path: Path) -> TestClient:
    db_path = str(tmp_path / "test.db")
    upload_dir = str(tmp_path / "uploads")
    test_settings = Settings(
        hindsight_api_key="",  # Offline unit test mode: recall fails gracefully
        gemini_api_key="",
        zai_api_key="",
        bank_hash_secret="test-secret-123",
        database_path=db_path,
        upload_dir=upload_dir,
    )
    init_db(db_path)

    app = create_app()
    app.dependency_overrides[get_settings] = lambda: test_settings
    return TestClient(app), test_settings


def test_health_endpoint_hides_keys(tmp_path: Path) -> None:
    client, _ = _make_test_client(tmp_path)
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["sqlite_connected"] is True
    assert "hindsight_api_key" not in data
    assert "gemini_api_key" not in data


def test_critical_bank_change_blocks_approval_until_verified(tmp_path: Path) -> None:
    client, settings = _make_test_client(tmp_path)
    conn = get_connection(settings.database_path)
    old_hash = hash_bank_account("111122227732", settings.bank_hash_secret)
    new_hash = hash_bank_account("888899999044", settings.bank_hash_secret)

    cur = conn.execute(
        """
        INSERT INTO suppliers (name, normalized_name, hindsight_bank_id, verified_terms, verified_currency, verified_bank_last4, verified_bank_hash)
        VALUES ('ABC Technologies', 'abc-technologies', 'vendormemory-demo__abc-technologies', 'Net 30', 'INR', '7732', ?)
        """,
        (old_hash,),
    )
    sup_id = int(cur.lastrowid)
    cur_inv = conn.execute(
        """
        INSERT INTO invoices (
            supplier_id, supplier_name_raw, invoice_number, invoice_date, due_date,
            currency, payment_terms, total_amount, bank_last4, bank_hash,
            file_name, file_path, file_hash, status
        ) VALUES (?, 'ABC Technologies', 'ABC-999', '2026-12-16', '2027-01-15', 'INR', 'Net 30', 26500.0, '9044', ?, 'abc.pdf', 'abc.pdf', ?, 'Pending Review')
        """,
        (sup_id, new_hash, sha256_bytes(b"abc-999")),
    )
    inv_id = int(cur_inv.lastrowid)
    conn.commit()
    conn.close()

    # Memory OFF should NOT show Bank Account Change
    off_resp = client.get(f"/api/invoices/{inv_id}/analysis?memory=false")
    assert off_resp.status_code == 200
    assert all(a["category"] != "Bank Account Change" for a in off_resp.json()["alerts"])

    # Memory ON flags Critical Bank Account Change and blocks approval
    on_resp = client.get(f"/api/invoices/{inv_id}/analysis?memory=true")
    assert on_resp.status_code == 200
    on_data = on_resp.json()
    assert on_data["approval_blocked"] is True
    assert on_data["invoice"]["status"] == "Verification Required"

    blocked_dec = client.post(
        f"/api/invoices/{inv_id}/decision",
        json={"decision": "approve", "reason": "Looks fine"},
    )
    assert blocked_dec.status_code == 400

    # Record independent verification -> unlocks approval
    ver_resp = client.post(
        f"/api/invoices/{inv_id}/verify",
        json={"method": "Phone callback", "notes": "Confirmed with Ananya Rao"},
    )
    assert ver_resp.status_code == 200
    assert ver_resp.json()["approval_blocked"] is False

    ok_dec = client.post(
        f"/api/invoices/{inv_id}/decision",
        json={"decision": "approve", "reason": "Verified new bank via phone callback"},
    )
    assert ok_dec.status_code == 200
    assert ok_dec.json()["status"] == "Approved"


def test_reject_requires_reason(tmp_path: Path) -> None:
    client, settings = _make_test_client(tmp_path)
    conn = get_connection(settings.database_path)
    cur = conn.execute(
        """
        INSERT INTO invoices (
            supplier_name_raw, invoice_number, invoice_date, due_date,
            currency, total_amount, file_name, file_path, file_hash, status
        ) VALUES ('Kiran Print Works', 'KPW-1', '2026-12-15', '2026-12-30', 'INR', 5000.0, 'kpw.pdf', 'kpw.pdf', ?, 'Pending Review')
        """,
        (sha256_bytes(b"kpw-1"),),
    )
    inv_id = int(cur.lastrowid)
    conn.commit()
    conn.close()

    bad = client.post(f"/api/invoices/{inv_id}/decision", json={"decision": "reject", "reason": ""})
    assert bad.status_code == 400

    good = client.post(f"/api/invoices/{inv_id}/decision", json={"decision": "reject", "reason": "Duplicate billing"})
    assert good.status_code == 200
    assert good.json()["status"] == "Rejected"


def test_p1_dashboard_separates_currencies_and_lists_alerts(tmp_path: Path) -> None:
    client, settings = _make_test_client(tmp_path)
    conn = get_connection(settings.database_path)
    conn.execute(
        """
        INSERT INTO invoices (
            supplier_name_raw, invoice_number, invoice_date, due_date,
            currency, total_amount, file_name, file_path, file_hash, status
        ) VALUES
        ('Supplier INR', 'INV-INR-1', '2026-12-10', '2026-12-25', 'INR', 10000.0, 'inr.pdf', 'inr.pdf', ?, 'Approved'),
        ('Supplier USD', 'INV-USD-1', '2026-12-11', NULL, 'USD', 500.0, 'usd.pdf', 'usd.pdf', ?, 'Pending Review')
        """,
        (sha256_bytes(b"inr-1"), sha256_bytes(b"usd-1")),
    )
    conn.commit()
    conn.close()

    dash = client.get("/api/dashboard")
    assert dash.status_code == 200
    data = dash.json()
    currencies = {c["currency"]: c for c in data["currency_totals"]}
    assert currencies["INR"]["approved_total"] == 10000.0
    assert currencies["USD"]["pending_total"] == 500.0
    assert len(currencies) == 2  # Never summed across currencies

    alerts = client.get("/api/alerts")
    assert alerts.status_code == 200
    assert any(a["invoice_number"] == "INV-USD-1" for a in alerts.json()["alerts"])

