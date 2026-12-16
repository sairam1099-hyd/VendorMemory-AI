"""Seed or reset VendorMemory AI demo history in SQLite AND real Vectorize Hindsight Cloud.

Usage:
  .venv\\Scripts\\python.exe scripts\\seed_demo.py --reset
"""

import argparse
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from app.core.config import get_settings
from app.core.security import hash_bank_account, sha256_bytes
from app.database.db import get_connection, init_db
from app.services.checks import normalize_supplier_name
from app.services.hindsight_service import (
    delete_supplier_bank,
    retain_fact,
    supplier_bank_id,
)


def reset_demo_state() -> None:
    settings = get_settings()
    settings.ensure_directories()

    # Delete ONLY demo banks tracked in this project's SQLite DB or known demo suppliers
    known_demo_norms = [
        "abc-technologies",
        "sharma-traders",
        "kiran-print-works",
    ]
    if Path(settings.database_path).exists():
        conn = get_connection(settings.database_path)
        try:
            rows = conn.execute("SELECT hindsight_bank_id FROM suppliers").fetchall()
            for r in rows:
                bid = r["hindsight_bank_id"]
                if bid.startswith(f"{settings.hindsight_bank_prefix}__"):
                    delete_supplier_bank(settings, bid)
        finally:
            conn.close()
        Path(settings.database_path).unlink()

    for norm in known_demo_norms:
        delete_supplier_bank(settings, supplier_bank_id(settings, norm))

    upload_dir = Path(settings.upload_dir)
    if upload_dir.exists():
        for f in upload_dir.glob("*.pdf"):
            f.unlink()


def seed_demo_data() -> None:
    settings = get_settings()
    settings.ensure_directories()
    init_db(settings.database_path)
    conn = get_connection(settings.database_path)

    try:
        # 1. Seed ABC Technologies (Scenarios A, B, C, E)
        abc_norm = normalize_supplier_name("ABC Technologies")
        abc_bank = supplier_bank_id(settings, abc_norm)
        abc_bank_raw = "551122337732"
        abc_hash = hash_bank_account(abc_bank_raw, settings.bank_hash_secret)

        cur = conn.execute(
            """
            INSERT INTO suppliers (
                name, normalized_name, hindsight_bank_id,
                verified_terms, verified_currency, verified_bank_last4, verified_bank_hash, trusted_contact
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "ABC Technologies",
                abc_norm,
                abc_bank,
                "Net 30",
                "INR",
                "7732",
                abc_hash,
                "Ananya Rao (+91-80-4102-8810)",
            ),
        )
        abc_id = int(cur.lastrowid)

        abc_history = [
            ("ABC-8645", "2026-09-20", 25000.0),
            ("ABC-8712", "2026-10-21", 28000.0),
            ("ABC-8790", "2026-11-20", 26500.0),
        ]
        for inv_no, dt, amt in abc_history:
            fake_bytes = f"seed-{inv_no}".encode("utf-8")
            conn.execute(
                """
                INSERT INTO invoices (
                    supplier_id, supplier_name_raw, invoice_number, invoice_date, due_date,
                    currency, payment_terms, subtotal, tax_amount, total_amount,
                    bank_last4, bank_hash, file_name, file_path, file_hash, status, is_exception
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Approved', 0)
                """,
                (
                    abc_id,
                    "ABC Technologies",
                    inv_no,
                    dt,
                    dt,
                    "INR",
                    "Net 30",
                    amt,
                    0.0,
                    amt,
                    "7732",
                    abc_hash,
                    f"seed_{inv_no}.pdf",
                    f"seed/{inv_no}.pdf",
                    sha256_bytes(fake_bytes),
                ),
            )

        abc_content = (
            "APPROVED_BASELINE | Supplier: ABC Technologies | Approved normal invoices: "
            "ABC-8645 (25000 INR on 2026-09-20), ABC-8712 (28000 INR on 2026-10-21), "
            "ABC-8790 (26500 INR on 2026-11-20). Verified terms: Net 30. Verified currency: INR. "
            "Verified bank account ends in 7732. Reviewer: Priya Nair (AP Lead)."
        )
        ok, err = retain_fact(
            settings,
            bank_id=abc_bank,
            content=abc_content,
            tags=["approved_invoice", "normal_history", "seed"],
            metadata={
                "source": "seed_demo.py",
                "date": "2026-11-20",
                "reviewer": settings.demo_reviewer_name,
                "status": "approved_normal",
            },
        )
        conn.execute(
            """
            INSERT INTO memory_operations (supplier_id, bank_id, operation, status, payload_summary, error_message)
            VALUES (?, ?, 'retain', ?, ?, ?)
            """,
            (abc_id, abc_bank, "success" if ok else "failed", abc_content, err),
        )

        # 2. Seed Sharma Traders (Scenario F baseline)
        sharma_norm = normalize_supplier_name("Sharma Traders")
        sharma_bank = supplier_bank_id(settings, sharma_norm)
        sharma_bank_raw = "778899004821"
        sharma_hash = hash_bank_account(sharma_bank_raw, settings.bank_hash_secret)

        cur = conn.execute(
            """
            INSERT INTO suppliers (
                name, normalized_name, hindsight_bank_id,
                verified_terms, verified_currency, verified_bank_last4, verified_bank_hash, trusted_contact
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "Sharma Traders",
                sharma_norm,
                sharma_bank,
                "Net 30",
                "INR",
                "4821",
                sharma_hash,
                "Vikram Sharma (+91-22-2650-1920)",
            ),
        )
        sharma_id = int(cur.lastrowid)

        sharma_history = [
            ("ST-2026-070", "2026-09-15", 18000.0),
            ("ST-2026-082", "2026-10-15", 18000.0),
            ("ST-2026-095", "2026-11-15", 18000.0),
        ]
        for inv_no, dt, amt in sharma_history:
            fake_bytes = f"seed-{inv_no}".encode("utf-8")
            conn.execute(
                """
                INSERT INTO invoices (
                    supplier_id, supplier_name_raw, invoice_number, invoice_date, due_date,
                    currency, payment_terms, subtotal, tax_amount, total_amount,
                    bank_last4, bank_hash, file_name, file_path, file_hash, status, is_exception
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Approved', 0)
                """,
                (
                    sharma_id,
                    "Sharma Traders",
                    inv_no,
                    dt,
                    dt,
                    "INR",
                    "Net 30",
                    amt,
                    0.0,
                    amt,
                    "4821",
                    sharma_hash,
                    f"seed_{inv_no}.pdf",
                    f"seed/{inv_no}.pdf",
                    sha256_bytes(fake_bytes),
                ),
            )

        sharma_content = (
            "APPROVED_BASELINE | Supplier: Sharma Traders | Normal baseline median: 18000 INR "
            "(approved invoices ST-2026-070, ST-2026-082, ST-2026-095). Verified terms: Net 30. "
            "Verified currency: INR. Verified bank account ends in 4821. Reviewer: Priya Nair (AP Lead)."
        )
        ok, err = retain_fact(
            settings,
            bank_id=sharma_bank,
            content=sharma_content,
            tags=["approved_invoice", "normal_history", "seed"],
            metadata={
                "source": "seed_demo.py",
                "date": "2026-11-15",
                "reviewer": settings.demo_reviewer_name,
                "status": "approved_normal",
            },
        )
        conn.execute(
            """
            INSERT INTO memory_operations (supplier_id, bank_id, operation, status, payload_summary, error_message)
            VALUES (?, ?, 'retain', ?, ?, ?)
            """,
            (sharma_id, sharma_bank, "success" if ok else "failed", sharma_content, err),
        )

        conn.commit()
        print("Seeded SQLite and retained baseline memories in Hindsight Cloud successfully.")
    finally:
        conn.close()


def main() -> int:
    parser = argparse.ArgumentParser(description="Seed or reset VendorMemory AI demo data.")
    parser.add_argument("--reset", action="store_true", help="Reset demo DB and Hindsight demo banks first.")
    args = parser.parse_args()

    if args.reset:
        reset_demo_state()
        print("Reset demo SQLite and Hindsight demo banks.")
    seed_demo_data()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
