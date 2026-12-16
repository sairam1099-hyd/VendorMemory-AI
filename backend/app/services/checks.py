"""Deterministic invoice comparison, normalization, and exception-cap rules."""

from datetime import date
from difflib import SequenceMatcher
from statistics import median
from typing import List, Optional, Tuple

from app.core.thresholds import (
    AMOUNT_DEVIATION_RATIO,
    AMOUNT_MIN_HISTORY_COUNT,
    ARITHMETIC_TOLERANCE,
    FREQUENCY_DEVIATION_RATIO,
    FREQUENCY_MIN_HISTORY_COUNT,
    SUPPLIER_CERTAIN_MATCH_SCORE,
    SUPPLIER_UNCERTAIN_MATCH_SCORE,
)
from app.schemas.invoice import (
    AlertSeverity,
    DeterministicAlert,
    InvoiceComparisonInput,
    RecalledExceptionLimit,
    SupplierHistoryContext,
)

_CORP_SUFFIXES = {"pvt", "private", "limited", "ltd", "llp", "inc", "corp", "llc", "co"}


def normalize_supplier_name(name: str) -> str:
    """Normalize supplier names for matching and Hindsight bank ID derivation."""
    cleaned = "".join(ch.lower() if ch.isalnum() or ch.isspace() else " " for ch in name)
    tokens = [tok for tok in cleaned.split() if tok not in _CORP_SUFFIXES]
    return "-".join(tokens) if tokens else "unknown-supplier"


def match_supplier_candidates(
    raw_name: str,
    existing_suppliers: List[Tuple[int, str, str]],
) -> Tuple[Optional[int], float, bool]:
    """Return (matched_supplier_id, best_score, needs_user_confirmation)."""
    target = normalize_supplier_name(raw_name)
    best_id: Optional[int] = None
    best_score = 0.0

    for sup_id, sup_name, sup_norm in existing_suppliers:
        if target == sup_norm:
            return sup_id, 1.0, False
        score = SequenceMatcher(None, target, normalize_supplier_name(sup_name)).ratio()
        if score > best_score:
            best_score = score
            best_id = sup_id

    if best_score >= SUPPLIER_CERTAIN_MATCH_SCORE:
        return best_id, best_score, False
    if best_score >= SUPPLIER_UNCERTAIN_MATCH_SCORE:
        return best_id, best_score, True
    return None, best_score, False


def _parse_iso_date(value: Optional[str]) -> Optional[date]:
    if not value:
        return None
    try:
        return date.fromisoformat(value.strip()[:10])
    except ValueError:
        return None


def run_current_invoice_checks(invoice: InvoiceComparisonInput) -> List[DeterministicAlert]:
    """Checks available when Memory is OFF: missing fields and arithmetic consistency."""
    alerts: List[DeterministicAlert] = []

    missing_fields: List[str] = []
    if not invoice.invoice_number:
        missing_fields.append("invoice_number")
    if not invoice.invoice_date:
        missing_fields.append("invoice_date")
    if not invoice.due_date:
        missing_fields.append("due_date")
    if not invoice.currency:
        missing_fields.append("currency")
    if invoice.total_amount is None:
        missing_fields.append("total_amount")

    if missing_fields:
        alerts.append(
            DeterministicAlert(
                title="Missing invoice fields require review",
                category="Completeness",
                severity=AlertSeverity.WARNING,
                current_value=", ".join(missing_fields),
                previous_verified_value="N/A",
                evidence=f"Fields extracted as null: {', '.join(missing_fields)}.",
                recommended_action="Confirm or fill in missing fields from the source PDF before saving.",
            )
        )

    if invoice.line_items and invoice.total_amount is not None:
        item_amounts = [item.amount for item in invoice.line_items if item.amount is not None]
        if len(item_amounts) == len(invoice.line_items):
            line_sum = round(sum(item_amounts), 2)
            tax = invoice.tax_amount or 0.0
            expected_with_tax = round(line_sum + tax, 2)
            if (
                abs(line_sum - invoice.total_amount) > ARITHMETIC_TOLERANCE
                and abs(expected_with_tax - invoice.total_amount) > ARITHMETIC_TOLERANCE
            ):
                alerts.append(
                    DeterministicAlert(
                        title="Line items do not match invoice total",
                        category="Arithmetic",
                        severity=AlertSeverity.WARNING,
                        current_value=f"Total {invoice.total_amount:.2f} vs items {line_sum:.2f} (+tax {tax:.2f})",
                        previous_verified_value="N/A",
                        evidence="Arithmetic mismatch detected on current document.",
                        recommended_action="Verify line item amounts, tax, and total against the PDF.",
                    )
                )

    return alerts


def run_memory_comparison_checks(
    invoice: InvoiceComparisonInput,
    history: SupplierHistoryContext,
    recalled_limits: List[RecalledExceptionLimit],
    recall_succeeded: bool,
) -> List[DeterministicAlert]:
    """Full deterministic comparison checks when Memory is ON."""
    alerts = run_current_invoice_checks(invoice)

    if history.earlier_same_number_invoice_id is not None:
        alerts.append(
            DeterministicAlert(
                title="Repeated invoice number with a different file",
                category="Duplicate Check",
                severity=AlertSeverity.WARNING,
                current_value=f"Invoice {invoice.invoice_number}",
                previous_verified_value=f"Earlier record #{history.earlier_same_number_invoice_id} ({history.earlier_same_number_date or 'unknown date'})",
                evidence="Same supplier and invoice number found on an earlier stored file with a different SHA-256 hash.",
                recommended_action="Confirm whether this is a corrected re-issue or a duplicate submission before approving.",
            )
        )

    has_verified_baseline = (
        history.supplier_id is not None
        and (
            len(history.approved_non_exception_amounts) > 0
            or history.verified_payment_terms is not None
            or history.verified_bank_hash is not None
        )
    )
    if not has_verified_baseline:
        alerts.append(
            DeterministicAlert(
                title="Insufficient supplier history to establish a normal pattern",
                category="New Supplier",
                severity=AlertSeverity.INFO,
                current_value=invoice.invoice_number or "New invoice",
                previous_verified_value="No verified supplier history",
                evidence="No prior approved baseline records exist for this supplier.",
                recommended_action="Perform standard new-supplier onboarding verification.",
            )
        )
        return alerts

    # Bank account check: any mismatch with verified account is Critical
    if history.verified_bank_hash and invoice.bank_hash and history.verified_bank_hash != invoice.bank_hash:
        alerts.append(
            DeterministicAlert(
                title="Bank account differs from verified supplier record",
                category="Bank Account Change",
                severity=AlertSeverity.CRITICAL,
                current_value=f"****{invoice.bank_last4 or 'XXXX'}",
                previous_verified_value=f"****{history.verified_bank_last4 or 'XXXX'}",
                evidence="Keyed HMAC bank account hash does not match the supplier's verified account.",
                recommended_action="Approval blocked until independent verification via a trusted supplier contact is recorded.",
            )
        )

    # Terms check
    if (
        history.verified_payment_terms
        and invoice.payment_terms
        and invoice.payment_terms.strip().lower() != history.verified_payment_terms.strip().lower()
    ):
        alerts.append(
            DeterministicAlert(
                title="Payment terms differ from verified supplier terms",
                category="Payment Terms",
                severity=AlertSeverity.WARNING,
                current_value=invoice.payment_terms,
                previous_verified_value=history.verified_payment_terms,
                evidence=f"Invoice specifies '{invoice.payment_terms}', whereas current verified terms are '{history.verified_payment_terms}'.",
                recommended_action="Confirm if the vendor officially updated payment terms or request a corrected invoice.",
            )
        )

    # Currency check
    if (
        history.verified_currency
        and invoice.currency
        and invoice.currency.strip().upper() != history.verified_currency.strip().upper()
    ):
        alerts.append(
            DeterministicAlert(
                title="Currency differs from verified supplier currency",
                category="Currency",
                severity=AlertSeverity.WARNING,
                current_value=invoice.currency.upper(),
                previous_verified_value=history.verified_currency.upper(),
                evidence=f"Invoice billed in {invoice.currency.upper()} instead of verified {history.verified_currency.upper()}.",
                recommended_action="Verify foreign-currency billing authorization before approval.",
            )
        )

    # Amount median check (>=3 approved non-exception invoices)
    if (
        invoice.total_amount is not None
        and len(history.approved_non_exception_amounts) >= AMOUNT_MIN_HISTORY_COUNT
    ):
        med = median(history.approved_non_exception_amounts)
        if med > 0:
            deviation = abs(invoice.total_amount - med) / med
            if deviation > AMOUNT_DEVIATION_RATIO:
                pct = deviation * 100
                alerts.append(
                    DeterministicAlert(
                        title=f"Invoice total differs by {pct:.1f}% from approved median",
                        category="Amount Deviation",
                        severity=AlertSeverity.WARNING,
                        current_value=f"{invoice.total_amount:.2f}",
                        previous_verified_value=f"Median {med:.2f} ({len(history.approved_non_exception_amounts)} approved invoices)",
                        evidence=f"Deviation {pct:.1f}% exceeds the {AMOUNT_DEVIATION_RATIO * 100:.0f}% threshold.",
                        recommended_action="Inspect line items and any recalled exception limits before deciding.",
                    )
                )

    # Billing frequency gap check (>=3 approved non-exception invoice dates -> >=2 prior gaps)
    current_dt = _parse_iso_date(invoice.invoice_date)
    parsed_dates = sorted(d for d in (_parse_iso_date(s) for s in history.approved_invoice_dates) if d is not None)
    if current_dt is not None and len(parsed_dates) >= FREQUENCY_MIN_HISTORY_COUNT:
        gaps = [(parsed_dates[i] - parsed_dates[i - 1]).days for i in range(1, len(parsed_dates)) if (parsed_dates[i] - parsed_dates[i - 1]).days > 0]
        if gaps:
            med_gap = median(gaps)
            current_gap = (current_dt - parsed_dates[-1]).days
            if med_gap > 0 and current_gap >= 0:
                gap_dev = abs(current_gap - med_gap) / med_gap
                if gap_dev > FREQUENCY_DEVIATION_RATIO:
                    alerts.append(
                        DeterministicAlert(
                            title="Billing interval differs from supplier cadence",
                            category="Billing Frequency",
                            severity=AlertSeverity.WARNING,
                            current_value=f"{current_gap} days since last invoice",
                            previous_verified_value=f"Median gap {med_gap:.0f} days",
                            evidence=f"Gap deviation {gap_dev * 100:.1f}% exceeds {FREQUENCY_DEVIATION_RATIO * 100:.0f}% threshold.",
                            recommended_action="Confirm whether an off-cycle or early invoice was expected.",
                        )
                    )

    # Exception limit check using RECALLED memory only (never apply cap if recall failed)
    if not recall_succeeded:
        alerts.append(
            DeterministicAlert(
                title="Hindsight memory recall failed — exception limits not applied",
                category="Memory Availability",
                severity=AlertSeverity.INFO,
                current_value="Recall unavailable",
                previous_verified_value="N/A",
                evidence="Could not retrieve past human exception limits from Hindsight; all variance alerts remain active.",
                recommended_action="Retry Hindsight recall or review manually without automated exception guidance.",
            )
        )
    elif recalled_limits and invoice.line_items:
        for limit in recalled_limits:
            target_type = limit.charge_type.strip().lower()
            matching_items = [
                item
                for item in invoice.line_items
                if item.amount is not None
                and (
                    item.charge_type.strip().lower() == target_type
                    or target_type in item.description.lower()
                )
            ]
            for item in matching_items:
                assert item.amount is not None
                if item.amount <= limit.max_approved_amount:
                    alerts.append(
                        DeterministicAlert(
                            title=f"{limit.charge_type.title()} charge within recalled approved exception limit",
                            category="Exception Limit Match",
                            severity=AlertSeverity.INFO,
                            current_value=f"{item.amount:.2f}",
                            previous_verified_value=f"Max approved: {limit.max_approved_amount:.2f}",
                            evidence=f"Recalled Hindsight decision: \"{limit.reason}\" ({limit.approved_date or 'recorded'}).",
                            recommended_action="Matches prior approved exception cap; human reviewer may approve with reason.",
                        )
                    )
                else:
                    alerts.append(
                        DeterministicAlert(
                            title=f"{limit.charge_type.title()} charge exceeds recalled approved exception limit",
                            category="Exception Limit Exceeded",
                            severity=AlertSeverity.WARNING,
                            current_value=f"{item.amount:.2f}",
                            previous_verified_value=f"Max approved: {limit.max_approved_amount:.2f}",
                            evidence=f"Charge {item.amount:.2f} exceeds recalled cap {limit.max_approved_amount:.2f} (\"{limit.reason}\").",
                            recommended_action="Request justification, reject excess charge, or record a new higher approval.",
                        )
                    )

    return alerts
