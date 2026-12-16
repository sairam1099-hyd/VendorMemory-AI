"""Generate synthetic, text-based PDFs in sample_invoices/ for Scenarios A through F."""

from pathlib import Path
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas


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


def generate_all(output_dir: Path = Path("sample_invoices")) -> list[Path]:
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
        target = output_dir / filename
        _write_invoice_pdf(target, lines)
        written.append(target)
    return written


if __name__ == "__main__":
    paths = generate_all()
    print(f"Generated {len(paths)} synthetic PDFs in sample_invoices/.")
