"""Unified CLI script to generate synthetic Scenarios A-F PDFs and seed/reset SQLite + Hindsight Cloud.

Usage:
  .venv\\Scripts\\python.exe backend\\seed_demo.py --reset
  .venv\\Scripts\\python.exe backend\\seed_demo.py
"""

import argparse
import sys
from pathlib import Path
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

ROOT_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.core.config import get_settings
from app.core.security import hash_bank_account, sha256_bytes
from app.database.db import get_connection, init_db
from app.services.checks import normalize_supplier_name
from app.services.hindsight_service import (
    delete_supplier_bank,
    retain_fact,
    supplier_bank_id,
)


def _write_invoice_pdf(path: Path, lines: list[str]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    c = canvas.Canvas(str(path), pagesize=A4)
    y = 790
    c.setFont("Helvetica-Bold", 13)
    c.drawString(50, y, lines[0])
    y -= 26
    c.setFont("Helvetica", 10)
    for line in lines[1:]:
        c.drawString(50, y, line)
        y -= 18
    c.save()


def generate_sample_pdfs(output_dir: Path | None = None) -> list[Path]:
    target_dir = output_dir or (ROOT_DIR / "sample_invoices")
    specs = {
        "scenario_a_abc_immediate.pdf": [
            "ABC TECHNOLOGIES INDIA LLP",
            "Invoice Number: ABC-8901",
            "Invoice Date: 2026-12-15",
            "Due Date: 2026-12-15",
            "Payment Terms: Immediate",
            "Currency: INR",
            "Line 1: Cloud Infrastructure Maintenance Retainer - INR 28500.00",
            "Subtotal: INR 28500.00",
            "Tax: INR 0.00",
            "Total Amount: INR 28500.00",
            "Bank Account: 551122337732",
        ],
        "scenario_b_abc_bank_change.pdf": [
            "ABC TECHNOLOGIES INDIA LLP",
            "Invoice Number: ABC-8902",
            "Invoice Date: 2026-12-16",
            "Due Date: 2027-01-15",
            "Payment Terms: Net 30",
            "Currency: INR",
            "Line 1: Cloud Infrastructure Maintenance Retainer - INR 26500.00",
            "Subtotal: INR 26500.00",
            "Tax: INR 0.00",
            "Total Amount: INR 26500.00",
            "Updated Bank Account: 889900119044",
        ],
        "scenario_c_abc_repeated_number.pdf": [
            "ABC TECHNOLOGIES INDIA LLP",
            "Invoice Number: ABC-8790",
            "Invoice Date: 2026-12-16",
            "Due Date: 2027-01-15",
            "Payment Terms: Net 30",
            "Currency: INR",
            "Line 1: Cloud Infrastructure Maintenance Retainer (Re-issued Copy) - INR 26500.00",
            "Subtotal: INR 26500.00",
            "Tax: INR 0.00",
            "Total Amount: INR 26500.00",
            "Bank Account: 551122337732",
        ],
        "scenario_d_new_supplier.pdf": [
            "KIRAN PRINT WORKS",
            "Invoice Number: KPW-001",
            "Invoice Date: 2026-12-15",
            "Payment Terms: Net 15",
            "Currency: INR",
            "Line 1: Annual Report Offset Printing (200 copies) - INR 9200.00",
            "Subtotal: INR 9200.00",
            "Total Amount: INR 9200.00",
            "Bank Account: 334455661190",
        ],
        "scenario_e_abc_net15.pdf": [
            "ABC TECHNOLOGIES INDIA LLP",
            "Invoice Number: ABC-8905",
            "Invoice Date: 2026-12-18",
            "Due Date: 2027-01-02",
            "Payment Terms: Net 15",
            "Currency: INR",
            "Line 1: Cloud Infrastructure Maintenance Retainer - INR 27000.00",
            "Subtotal: INR 27000.00",
            "Tax: INR 0.00",
            "Total Amount: INR 27000.00",
            "Bank Account: 551122337732",
        ],
        "scenario_f1_sharma_freight_4500.pdf": [
            "SHARMA TRADERS PVT. LTD.",
            "Invoice Number: ST-2026-114",
            "Invoice Date: 2026-12-14",
            "Due Date: 2027-01-13",
            "Payment Terms: Net 30",
            "Currency: INR",
            "Line 1: Industrial Packaging Supplies (Batch #409) - INR 18000.00",
            "Line 2: Dedicated Freight & Cold-Chain Transport - INR 4500.00",
            "Subtotal: INR 22500.00",
            "Tax: INR 0.00",
            "Total Amount: INR 22500.00",
            "Bank Account: 778899004821",
        ],
        "scenario_f2_sharma_freight_4800.pdf": [
            "SHARMA TRADERS PVT. LTD.",
            "Invoice Number: ST-2026-121",
            "Invoice Date: 2026-12-21",
            "Due Date: 2027-01-20",
            "Payment Terms: Net 30",
            "Currency: INR",
            "Line 1: Industrial Packaging Supplies (Batch #415) - INR 18000.00",
            "Line 2: Dedicated Freight & Cold-Chain Transport - INR 4800.00",
            "Subtotal: INR 22800.00",
            "Tax: INR 0.00",
            "Total Amount: INR 22800.00",
            "Bank Account: 778899004821",
        ],
        "scenario_f3_sharma_freight_12000.pdf": [
            "SHARMA TRADERS PVT. LTD.",
            "Invoice Number: ST-2026-129",
            "Invoice Date: 2026-12-28",
            "Due Date: 2027-01-27",
            "Payment Terms: Net 30",
            "Currency: INR",
            "Line 1: Industrial Packaging Supplies (Batch #422) - INR 18000.00",
            "Line 2: Emergency Air Freight Surcharge - INR 12000.00",
            "Subtotal: INR 30000.00",
            "Tax: INR 0.00",
            "Total Amount: INR 30000.00",
            "Bank Account: 778899004821",
        ],
    }

    written: list[Path] = []
    for filename, lines in specs.items():
        target = target_dir / filename
        _write_invoice_pdf(target, lines)
        written.append(target)
    return written


def reset_demo_state() -> None:
    settings = get_settings()
    settings.ensure_directories()

    known_demo_norms = ["abc-technologies", "sharma-traders", "kiran-print-works"]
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
        # 1. ABC Technologies (Scenarios A, B, C, E)
        abc_norm = normalize_supplier_name("ABC Technologies")
        abc_bank = supplier_bank_id(settings, abc_norm)
        abc_hash = hash_bank_account("551122337732", settings.bank_hash_secret)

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
                    sha256_bytes(f"seed-{inv_no}".encode("utf-8")),
                ),
            )

        abc_content = (
            "APPROVED_BASELINE | Supplier: ABC Technologies | Approved normal invoices: "
            "ABC-8645 (25000 INR on 2026-09-20), ABC-8712 (28000 INR on 2026-10-21), "
            "ABC-8790 (26500 INR on 2026-11-20). Verified terms: Net 30. Verified currency: INR. "
            "Verified bank account ends in 7732. Reviewer: Priya Nair (AP Lead)."
        )
        ok_abc, err_abc = retain_fact(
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
            INSERT INTO memory_operations (
                supplier_id, bank_id, operation, status, payload_summary,
                recalled_summary, ai_explanation, human_outcome, error_message
            ) VALUES (?, ?, 'retain', ?, ?, ?, ?, ?, ?)
            """,
            (
                abc_id,
                abc_bank,
                "success" if ok_abc else "failed",
                abc_content,
                "Baseline seed (3 approved invoices on Net 30, bank ****7732).",
                "Baseline history retained into supplier memory bank.",
                f"Seeded verified baseline by {settings.demo_reviewer_name}.",
                err_abc,
            ),
        )

        # 2. Sharma Traders (Scenario F baseline)
        sharma_norm = normalize_supplier_name("Sharma Traders")
        sharma_bank = supplier_bank_id(settings, sharma_norm)
        sharma_hash = hash_bank_account("778899004821", settings.bank_hash_secret)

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
                    sha256_bytes(f"seed-{inv_no}".encode("utf-8")),
                ),
            )

        sharma_content = (
            "APPROVED_BASELINE | Supplier: Sharma Traders | Normal baseline median: 18000 INR "
            "(approved invoices ST-2026-070, ST-2026-082, ST-2026-095). Verified terms: Net 30. "
            "Verified currency: INR. Verified bank account ends in 4821. Reviewer: Priya Nair (AP Lead)."
        )
        ok_sharma, err_sharma = retain_fact(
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
            INSERT INTO memory_operations (
                supplier_id, bank_id, operation, status, payload_summary,
                recalled_summary, ai_explanation, human_outcome, error_message
            ) VALUES (?, ?, 'retain', ?, ?, ?, ?, ?, ?)
            """,
            (
                sharma_id,
                sharma_bank,
                "success" if ok_sharma else "failed",
                sharma_content,
                "Baseline seed (3 approved invoices median ₹18,000, Net 30, bank ****4821).",
                "Baseline history retained into supplier memory bank.",
                f"Seeded verified baseline by {settings.demo_reviewer_name}.",
                err_sharma,
            ),
        )

        conn.commit()
        if not ok_abc or not ok_sharma:
            raise RuntimeError(f"Hindsight retain failed during seed: abc={err_abc}, sharma={err_sharma}")
        print("Seeded SQLite and retained baseline memories in Hindsight Cloud successfully.")
    finally:
        conn.close()


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate sample PDFs and seed/reset VendorMemory AI demo data.")
    parser.add_argument("--reset", action="store_true", help="Reset demo DB and Hindsight demo banks first.")
    parser.add_argument("--pdfs-only", action="store_true", help="Only generate synthetic PDFs in sample_invoices/.")
    args = parser.parse_args()

    paths = generate_sample_pdfs()
    print(f"Generated {len(paths)} synthetic PDFs in sample_invoices/.")
    if args.pdfs_only:
        return 0

    if args.reset:
        reset_demo_state()
        print("Reset demo SQLite, uploads, and Hindsight demo banks.")
    seed_demo_data()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
