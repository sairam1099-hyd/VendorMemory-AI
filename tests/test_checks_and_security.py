"""Unit tests for deterministic check rules and bank security masking."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from app.core.security import extract_bank_account, hash_bank_account, mask_sensitive_bank_text
from app.schemas.invoice import (
    AlertSeverity,
    InvoiceComparisonInput,
    LineItemSchema,
    RecalledExceptionLimit,
    SupplierHistoryContext,
)
from app.services.checks import (
    match_supplier_candidates,
    normalize_supplier_name,
    run_current_invoice_checks,
    run_memory_comparison_checks,
)


def test_bank_extraction_hashing_and_masking() -> None:
    sample = "Please remit to HDFC Bank Account: 0045 1234 5678 4821 immediately."
    raw, last4 = extract_bank_account(sample)
    assert raw == "0045123456784821"
    assert last4 == "4821"

    masked = mask_sensitive_bank_text(sample)
    assert "0045" not in masked
    assert "****4821" in masked

    digest1 = hash_bank_account("0045 1234 5678 4821", "secret-key")
    digest2 = hash_bank_account("0045123456784821", "secret-key")
    assert digest1 == digest2


def test_memory_off_checks_only_current_invoice() -> None:
    inv = InvoiceComparisonInput(
        invoice_number="KPW-001",
        invoice_date="2026-12-15",
        due_date=None,
        currency="INR",
        total_amount=9200.0,
        line_items=[LineItemSchema(description="Printing", amount=9200.0)],
    )
    alerts = run_current_invoice_checks(inv)
    assert len(alerts) == 1
    assert alerts[0].category == "Completeness"
    assert "due_date" in alerts[0].current_value


def test_scenario_b_bank_change_is_critical() -> None:
    inv = InvoiceComparisonInput(
        invoice_number="ABC-8842",
        invoice_date="2026-12-15",
        due_date="2027-01-14",
        currency="INR",
        payment_terms="Net 30",
        total_amount=26500.0,
        bank_last4="9044",
        bank_hash=hash_bank_account("999900009044", "secret"),
    )
    history = SupplierHistoryContext(
        supplier_id=1,
        supplier_name="ABC Technologies",
        approved_non_exception_amounts=[25000.0, 28000.0, 26500.0],
        verified_payment_terms="Net 30",
        verified_currency="INR",
        verified_bank_last4="7732",
        verified_bank_hash=hash_bank_account("111122227732", "secret"),
    )
    alerts = run_memory_comparison_checks(inv, history, recalled_limits=[], recall_succeeded=True)
    critical = [a for a in alerts if a.severity == AlertSeverity.CRITICAL]
    assert len(critical) == 1
    assert critical[0].category == "Bank Account Change"


def test_scenario_f_freight_within_and_outside_recalled_limit() -> None:
    history = SupplierHistoryContext(
        supplier_id=2,
        supplier_name="Sharma Traders",
        approved_non_exception_amounts=[18000.0, 18000.0, 18000.0],
        verified_payment_terms="Net 30",
        verified_currency="INR",
    )
    recalled = [
        RecalledExceptionLimit(
            charge_type="freight",
            max_approved_amount=5000.0,
            reason="freight billed separately, approved up to 5000",
            approved_date="2026-11-18",
        )
    ]

    within_inv = InvoiceComparisonInput(
        invoice_number="ST-114",
        invoice_date="2026-12-14",
        due_date="2027-01-13",
        currency="INR",
        payment_terms="Net 30",
        total_amount=22500.0,
        line_items=[
            LineItemSchema(description="Supplies", charge_type="standard", amount=18000.0),
            LineItemSchema(description="Freight", charge_type="freight", amount=4500.0),
        ],
    )
    alerts_within = run_memory_comparison_checks(within_inv, history, recalled, recall_succeeded=True)
    categories_within = {a.category for a in alerts_within}
    assert "Amount Deviation" in categories_within
    assert "Exception Limit Match" in categories_within

    over_inv = InvoiceComparisonInput(
        invoice_number="ST-120",
        invoice_date="2026-12-20",
        due_date="2027-01-19",
        currency="INR",
        payment_terms="Net 30",
        total_amount=30000.0,
        line_items=[
            LineItemSchema(description="Supplies", charge_type="standard", amount=18000.0),
            LineItemSchema(description="Freight", charge_type="freight", amount=12000.0),
        ],
    )
    alerts_over = run_memory_comparison_checks(over_inv, history, recalled, recall_succeeded=True)
    categories_over = {a.category for a in alerts_over}
    assert "Exception Limit Exceeded" in categories_over

    # If recall fails, cap must NOT be applied
    alerts_recall_failed = run_memory_comparison_checks(within_inv, history, recalled, recall_succeeded=False)
    categories_failed = {a.category for a in alerts_recall_failed}
    assert "Memory Availability" in categories_failed
    assert "Exception Limit Match" not in categories_failed


def test_supplier_normalization_and_matching() -> None:
    assert normalize_supplier_name("ABC Technologies Pvt. Ltd.") == "abc-technologies"
    sup_id, score, uncertain = match_supplier_candidates(
        "ABC Technologes",
        [(1, "ABC Technologies", "abc-technologies")],
    )
    assert sup_id == 1
    assert score >= 0.90
    assert uncertain is False
