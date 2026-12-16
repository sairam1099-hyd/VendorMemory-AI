"""Core Accounts Payable workflow orchestration: upload, analysis, review decisions, and memory logging."""

import json
from datetime import datetime, timezone
from pathlib import Path
from statistics import median
from typing import Any, Dict, List, Optional, Tuple

from app.core.config import Settings
from app.core.security import (
    extract_bank_account,
    hash_bank_account,
    mask_sensitive_bank_text,
    sha256_bytes,
)
from app.database.db import get_connection
from app.schemas.invoice import (
    AlertSeverity,
    DeterministicAlert,
    ExtractedInvoiceFields,
    InvoiceComparisonInput,
    LineItemSchema,
    ReviewStatus,
    SupplierHistoryContext,
)
from app.services.checks import (
    match_supplier_candidates,
    normalize_supplier_name,
    run_current_invoice_checks,
    run_memory_comparison_checks,
)
from app.services.hindsight_service import (
    HindsightRecallResult,
    recall_supplier_memory,
    reflect_supplier_memory,
    retain_fact,
    supplier_bank_id,
)
from app.services.llm_service import (
    extract_invoice_fields_with_llm,
    generate_grounded_explanation,
)
from app.services.pdf_extractor import extract_text_from_document, validate_upload


class DuplicateFileError(Exception):
    def __init__(self, existing_invoice_id: int, invoice_number: Optional[str]) -> None:
        self.existing_invoice_id = existing_invoice_id
        self.invoice_number = invoice_number
        super().__init__(
            f"Identical file already uploaded as Invoice #{existing_invoice_id} ({invoice_number or 'unnumbered'})."
        )


def _now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


def _log_audit(
    conn,
    action: str,
    actor: str,
    invoice_id: Optional[int] = None,
    supplier_id: Optional[int] = None,
    reason: Optional[str] = None,
    details: Optional[dict] = None,
) -> None:
    conn.execute(
        """
        INSERT INTO audit_log (invoice_id, supplier_id, action, actor, reason, details_json)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (
            invoice_id,
            supplier_id,
            action,
            actor,
            reason,
            json.dumps(details) if details else None,
        ),
    )


def _record_memory_operation(
    conn,
    bank_id: str,
    operation: str,
    status: str,
    supplier_id: Optional[int] = None,
    invoice_id: Optional[int] = None,
    payload_summary: Optional[str] = None,
    recalled_summary: Optional[str] = None,
    ai_explanation: Optional[str] = None,
    human_outcome: Optional[str] = None,
    error_message: Optional[str] = None,
) -> int:
    cur = conn.execute(
        """
        INSERT INTO memory_operations (
            supplier_id, invoice_id, bank_id, operation, status,
            payload_summary, recalled_summary, ai_explanation, human_outcome, error_message
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            supplier_id,
            invoice_id,
            bank_id,
            operation,
            status,
            payload_summary,
            recalled_summary,
            ai_explanation,
            human_outcome,
            error_message,
        ),
    )
    return int(cur.lastrowid)


def _get_or_create_supplier(
    conn,
    settings: Settings,
    supplier_name: str,
    explicit_supplier_id: Optional[int] = None,
) -> Tuple[int, str, bool, Optional[Dict[str, Any]]]:
    """Resolve supplier record. Returns (supplier_id, bank_id, needs_confirmation, candidate_info)."""
    if explicit_supplier_id is not None:
        row = conn.execute("SELECT * FROM suppliers WHERE id = ?", (explicit_supplier_id,)).fetchone()
        if row:
            return int(row["id"]), row["hindsight_bank_id"], False, None

    rows = conn.execute("SELECT id, name, normalized_name FROM suppliers").fetchall()
    candidates = [(int(r["id"]), r["name"], r["normalized_name"]) for r in rows]
    matched_id, score, needs_confirmation = match_supplier_candidates(supplier_name, candidates)

    if matched_id is not None and not needs_confirmation:
        row = conn.execute("SELECT id, hindsight_bank_id FROM suppliers WHERE id = ?", (matched_id,)).fetchone()
        return int(row["id"]), row["hindsight_bank_id"], False, None

    if matched_id is not None and needs_confirmation:
        row = conn.execute("SELECT id, name, hindsight_bank_id FROM suppliers WHERE id = ?", (matched_id,)).fetchone()
        return (
            int(row["id"]),
            row["hindsight_bank_id"],
            True,
            {"candidate_id": int(row["id"]), "candidate_name": row["name"], "score": round(score, 2)},
        )

    norm = normalize_supplier_name(supplier_name)
    bank_id = supplier_bank_id(settings, norm)
    cur = conn.execute(
        """
        INSERT INTO suppliers (name, normalized_name, hindsight_bank_id)
        VALUES (?, ?, ?)
        """,
        (supplier_name.strip() or "Unknown Supplier", norm, bank_id),
    )
    return int(cur.lastrowid), bank_id, False, None


def _build_supplier_history_context(
    conn,
    supplier_id: Optional[int],
    invoice_id: Optional[int],
    invoice_number: Optional[str],
) -> SupplierHistoryContext:
    if supplier_id is None:
        return SupplierHistoryContext()

    sup = conn.execute("SELECT * FROM suppliers WHERE id = ?", (supplier_id,)).fetchone()
    if not sup:
        return SupplierHistoryContext()

    approved_rows = conn.execute(
        """
        SELECT total_amount, invoice_date, is_exception
        FROM invoices
        WHERE supplier_id = ? AND status = 'Approved' AND id != COALESCE(?, -1)
        ORDER BY invoice_date ASC
        """,
        (supplier_id, invoice_id),
    ).fetchall()

    non_exc_amounts = [
        float(r["total_amount"])
        for r in approved_rows
        if r["is_exception"] == 0 and r["total_amount"] is not None
    ]
    non_exc_dates = [
        str(r["invoice_date"])
        for r in approved_rows
        if r["is_exception"] == 0 and r["invoice_date"]
    ]

    earlier_id = None
    earlier_date = None
    if invoice_number:
        dup_row = conn.execute(
            """
            SELECT id, invoice_date
            FROM invoices
            WHERE supplier_id = ? AND LOWER(TRIM(invoice_number)) = LOWER(TRIM(?))
              AND id != COALESCE(?, -1)
            ORDER BY id ASC
            LIMIT 1
            """,
            (supplier_id, invoice_number, invoice_id),
        ).fetchone()
        if dup_row:
            earlier_id = int(dup_row["id"])
            earlier_date = dup_row["invoice_date"]

    return SupplierHistoryContext(
        supplier_id=int(sup["id"]),
        supplier_name=sup["name"],
        approved_non_exception_amounts=non_exc_amounts,
        approved_invoice_dates=non_exc_dates,
        verified_payment_terms=sup["verified_terms"],
        verified_currency=sup["verified_currency"],
        verified_bank_last4=sup["verified_bank_last4"],
        verified_bank_hash=sup["verified_bank_hash"],
        earlier_same_number_invoice_id=earlier_id,
        earlier_same_number_date=earlier_date,
    )


def _fetch_invoice_dict(conn, invoice_id: int) -> Dict[str, Any]:
    row = conn.execute("SELECT * FROM invoices WHERE id = ?", (invoice_id,)).fetchone()
    if not row:
        raise ValueError(f"Invoice #{invoice_id} not found")
    items = conn.execute(
        "SELECT id, description, charge_type, amount FROM invoice_line_items WHERE invoice_id = ? ORDER BY id ASC",
        (invoice_id,),
    ).fetchall()
    sup = None
    if row["supplier_id"] is not None:
        sup = conn.execute("SELECT id, name, normalized_name, hindsight_bank_id FROM suppliers WHERE id = ?", (row["supplier_id"],)).fetchone()

    return {
        "id": int(row["id"]),
        "supplier_id": row["supplier_id"],
        "supplier_name": sup["name"] if sup else row["supplier_name_raw"],
        "supplier_normalized": sup["normalized_name"] if sup else None,
        "hindsight_bank_id": sup["hindsight_bank_id"] if sup else None,
        "invoice_number": row["invoice_number"],
        "invoice_date": row["invoice_date"],
        "due_date": row["due_date"],
        "currency": row["currency"],
        "payment_terms": row["payment_terms"],
        "subtotal": row["subtotal"],
        "tax_amount": row["tax_amount"],
        "total_amount": row["total_amount"],
        "bank_last4": row["bank_last4"],
        "file_name": row["file_name"],
        "file_hash": row["file_hash"],
        "masked_text": row["masked_text"],
        "status": row["status"],
        "is_exception": bool(row["is_exception"]),
        "exception_charge_type": row["exception_charge_type"],
        "exception_max_amount": row["exception_max_amount"],
        "exception_reason": row["exception_reason"],
        "verified_by_method": row["verified_by_method"],
        "verified_notes": row["verified_notes"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
        "line_items": [
            {
                "id": str(i["id"]),
                "description": i["description"],
                "charge_type": i["charge_type"],
                "amount": i["amount"],
            }
            for i in items
        ],
    }


def analyze_invoice(
    settings: Settings,
    invoice_id: int,
    memory_enabled: bool = True,
    log_recall: bool = True,
    include_explanation: bool = True,
) -> Dict[str, Any]:
    """Run deterministic checks and grounded AI explanation for an invoice with Memory ON or OFF."""
    conn = get_connection(settings.database_path)
    try:
        inv_data = _fetch_invoice_dict(conn, invoice_id)
        row = conn.execute("SELECT bank_hash FROM invoices WHERE id = ?", (invoice_id,)).fetchone()
        comp_input = InvoiceComparisonInput(
            invoice_number=inv_data["invoice_number"],
            invoice_date=inv_data["invoice_date"],
            due_date=inv_data["due_date"],
            currency=inv_data["currency"],
            payment_terms=inv_data["payment_terms"],
            subtotal=inv_data["subtotal"],
            tax_amount=inv_data["tax_amount"],
            total_amount=inv_data["total_amount"],
            bank_last4=inv_data["bank_last4"],
            bank_hash=row["bank_hash"] if row else None,
            line_items=[
                LineItemSchema(
                    description=li["description"],
                    charge_type=li["charge_type"],
                    amount=li["amount"],
                )
                for li in inv_data["line_items"]
            ],
        )

        recalled_facts: List[dict] = []
        recall_succeeded = True
        recall_error: Optional[str] = None

        if not memory_enabled:
            alerts = run_current_invoice_checks(comp_input)
        else:
            bank_id = inv_data["hindsight_bank_id"]
            if bank_id:
                query = (
                    f"Invoice {inv_data['invoice_number']} amount {inv_data['total_amount']} "
                    f"terms {inv_data['payment_terms']} bank {inv_data['bank_last4']} "
                    "approved baseline, payment terms, bank account, and approved exceptions"
                )
                recall_res: HindsightRecallResult = recall_supplier_memory(settings, bank_id, query)
                recall_succeeded = recall_res.succeeded
                recalled_facts = recall_res.facts
                recall_error = recall_res.error_message
            else:
                recall_res = HindsightRecallResult(succeeded=True, facts=[], limits=[])

            history = _build_supplier_history_context(
                conn,
                inv_data["supplier_id"],
                invoice_id,
                inv_data["invoice_number"],
            )
            alerts = run_memory_comparison_checks(
                comp_input,
                history,
                recalled_limits=recall_res.limits,
                recall_succeeded=recall_succeeded,
            )

        # Enforce Verification Required status if Critical alert exists and not yet verified
        has_critical = any(a.severity == AlertSeverity.CRITICAL for a in alerts)
        if (
            has_critical
            and inv_data["status"] == ReviewStatus.PENDING_REVIEW.value
            and not inv_data["verified_by_method"]
        ):
            conn.execute(
                "UPDATE invoices SET status = ?, updated_at = ? WHERE id = ?",
                (ReviewStatus.VERIFICATION_REQUIRED.value, _now_iso(), invoice_id),
            )
            conn.commit()
            inv_data["status"] = ReviewStatus.VERIFICATION_REQUIRED.value

        fact_texts = [f.get("text", "") for f in recalled_facts if f.get("text")]
        if include_explanation:
            explanation, recommendation, llm_provider = generate_grounded_explanation(
                settings,
                memory_enabled=memory_enabled,
                invoice_summary={
                    "supplier_name": inv_data["supplier_name"],
                    "invoice_number": inv_data["invoice_number"],
                    "total_amount": inv_data["total_amount"],
                    "currency": inv_data["currency"],
                    "payment_terms": inv_data["payment_terms"],
                    "bank_last4": inv_data["bank_last4"],
                    "line_items": inv_data["line_items"],
                },
                alerts=alerts,
                recalled_facts=fact_texts,
            )
        else:
            explanation = "; ".join(a.title for a in alerts) or "All deterministic checks passed."
            recommendation = "Decision validation check."
            llm_provider = "deterministic-only"

        if memory_enabled and log_recall and inv_data["hindsight_bank_id"]:
            _record_memory_operation(
                conn,
                bank_id=inv_data["hindsight_bank_id"],
                operation="recall",
                status="success" if recall_succeeded else "failed",
                supplier_id=inv_data["supplier_id"],
                invoice_id=invoice_id,
                payload_summary=(
                    f"Invoice {inv_data['invoice_number'] or 'N/A'} • "
                    f"Amount: {inv_data['total_amount']} {inv_data['currency'] or ''} • "
                    f"Terms: {inv_data['payment_terms'] or 'N/A'} • "
                    f"Bank: ****{inv_data['bank_last4'] or 'XXXX'}"
                ),
                recalled_summary=" | ".join(fact_texts[:3]) if fact_texts else "0 recalled memories (new or empty bank).",
                ai_explanation=explanation,
                human_outcome=f"Status: {inv_data['status']} (awaiting human decision)"
                if inv_data["status"] not in ("Approved", "Rejected")
                else f"Finalized: {inv_data['status']}",
                error_message=recall_error,
            )
            conn.commit()

        return {
            "invoice": inv_data,
            "memory_enabled": memory_enabled,
            "recall_succeeded": recall_succeeded,
            "recall_error": recall_error,
            "recalled_facts": recalled_facts,
            "alerts": [a.model_dump() for a in alerts],
            "ai_explanation": explanation,
            "ai_recommendation": recommendation,
            "llm_provider": llm_provider,
            "has_critical_alert": has_critical,
            "approval_blocked": has_critical and not bool(inv_data["verified_by_method"]),
        }
    finally:
        conn.close()


def process_uploaded_invoice(
    settings: Settings,
    filename: str,
    content: bytes,
) -> Dict[str, Any]:
    """Validate, deduplicate, extract, mask, store draft in SQLite, and return initial analysis."""
    settings.ensure_directories()
    validate_upload(filename, content)
    file_hash = sha256_bytes(content)

    conn = get_connection(settings.database_path)
    try:
        dup = conn.execute(
            "SELECT id, invoice_number FROM invoices WHERE file_hash = ?",
            (file_hash,),
        ).fetchone()
        if dup:
            raise DuplicateFileError(int(dup["id"]), dup["invoice_number"])

        raw_text = extract_text_from_document(filename, content)
        raw_bank, bank_last4 = extract_bank_account(raw_text)
        bank_hash = hash_bank_account(raw_bank, settings.bank_hash_secret) if raw_bank else None
        masked_text = mask_sensitive_bank_text(raw_text)

        extracted, extraction_provider = extract_invoice_fields_with_llm(settings, masked_text)

        # Store uploaded PDF locally
        safe_name = f"{file_hash[:12]}_{Path(filename).name}"
        dest_path = Path(settings.upload_dir) / safe_name
        dest_path.write_bytes(content)

        supplier_id: Optional[int] = None
        needs_supplier_confirmation = False
        supplier_candidate: Optional[Dict[str, Any]] = None
        if extracted.supplier_name:
            supplier_id, _, needs_supplier_confirmation, supplier_candidate = _get_or_create_supplier(
                conn, settings, extracted.supplier_name
            )

        cur = conn.execute(
            """
            INSERT INTO invoices (
                supplier_id, supplier_name_raw, invoice_number, invoice_date, due_date,
                currency, payment_terms, subtotal, tax_amount, total_amount,
                bank_last4, bank_hash, file_name, file_path, file_hash, masked_text, status
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                supplier_id,
                extracted.supplier_name,
                extracted.invoice_number,
                extracted.invoice_date,
                extracted.due_date,
                extracted.currency,
                extracted.payment_terms,
                extracted.subtotal,
                extracted.tax_amount,
                extracted.total_amount,
                bank_last4,
                bank_hash,
                Path(filename).name,
                str(dest_path),
                file_hash,
                masked_text,
                ReviewStatus.PENDING_REVIEW.value,
            ),
        )
        invoice_id = int(cur.lastrowid)

        for item in extracted.line_items:
            conn.execute(
                """
                INSERT INTO invoice_line_items (invoice_id, description, charge_type, amount)
                VALUES (?, ?, ?, ?)
                """,
                (invoice_id, item.description, item.charge_type, item.amount),
            )

        _log_audit(
            conn,
            action="uploaded_and_extracted",
            actor=settings.demo_reviewer_name,
            invoice_id=invoice_id,
            supplier_id=supplier_id,
            details={"extraction_provider": extraction_provider, "file_name": Path(filename).name},
        )
        conn.commit()
    finally:
        conn.close()

    analysis = analyze_invoice(settings, invoice_id, memory_enabled=True, log_recall=True)
    analysis["extraction_provider"] = extraction_provider
    analysis["needs_supplier_confirmation"] = needs_supplier_confirmation
    analysis["supplier_candidate"] = supplier_candidate
    return analysis


def update_invoice_fields(
    settings: Settings,
    invoice_id: int,
    payload: Dict[str, Any],
) -> Dict[str, Any]:
    """Persist user edits to extracted invoice fields and re-run analysis."""
    conn = get_connection(settings.database_path)
    try:
        existing = conn.execute("SELECT * FROM invoices WHERE id = ?", (invoice_id,)).fetchone()
        if not existing:
            raise ValueError(f"Invoice #{invoice_id} not found")
        if existing["status"] in (ReviewStatus.APPROVED.value, ReviewStatus.REJECTED.value):
            raise ValueError("Finalized invoices cannot be edited.")

        supplier_id = payload.get("confirmed_supplier_id") or existing["supplier_id"]
        supplier_name = payload.get("supplier_name")
        if payload.get("create_new_supplier") and supplier_name:
            norm = normalize_supplier_name(supplier_name)
            existing_norm = conn.execute("SELECT id FROM suppliers WHERE normalized_name = ?", (norm,)).fetchone()
            if existing_norm:
                supplier_id = int(existing_norm["id"])
            else:
                cur_sup = conn.execute(
                    "INSERT INTO suppliers (name, normalized_name, hindsight_bank_id) VALUES (?, ?, ?)",
                    (supplier_name.strip(), norm, supplier_bank_id(settings, norm)),
                )
                supplier_id = int(cur_sup.lastrowid)
        elif supplier_name and payload.get("confirmed_supplier_id") is None:
            supplier_id, _, _, _ = _get_or_create_supplier(conn, settings, supplier_name)

        bank_last4 = payload.get("bank_last4", existing["bank_last4"])
        bank_hash = existing["bank_hash"]
        if payload.get("new_bank_account"):
            bank_hash = hash_bank_account(str(payload["new_bank_account"]), settings.bank_hash_secret)
            bank_last4 = str(payload["new_bank_account"]).strip()[-4:]

        conn.execute(
            """
            UPDATE invoices
            SET supplier_id = ?, supplier_name_raw = ?, invoice_number = ?, invoice_date = ?,
                due_date = ?, currency = ?, payment_terms = ?, subtotal = ?, tax_amount = ?,
                total_amount = ?, bank_last4 = ?, bank_hash = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                supplier_id,
                supplier_name if supplier_name is not None else existing["supplier_name_raw"],
                payload.get("invoice_number", existing["invoice_number"]),
                payload.get("invoice_date", existing["invoice_date"]),
                payload.get("due_date", existing["due_date"]),
                payload.get("currency", existing["currency"]),
                payload.get("payment_terms", existing["payment_terms"]),
                payload.get("subtotal", existing["subtotal"]),
                payload.get("tax_amount", existing["tax_amount"]),
                payload.get("total_amount", existing["total_amount"]),
                bank_last4,
                bank_hash,
                _now_iso(),
                invoice_id,
            ),
        )

        if "line_items" in payload and isinstance(payload["line_items"], list):
            conn.execute("DELETE FROM invoice_line_items WHERE invoice_id = ?", (invoice_id,))
            for li in payload["line_items"]:
                conn.execute(
                    """
                    INSERT INTO invoice_line_items (invoice_id, description, charge_type, amount)
                    VALUES (?, ?, ?, ?)
                    """,
                    (
                        invoice_id,
                        li.get("description", ""),
                        li.get("charge_type", "standard"),
                        li.get("amount"),
                    ),
                )

        _log_audit(
            conn,
            action="fields_updated",
            actor=settings.demo_reviewer_name,
            invoice_id=invoice_id,
            supplier_id=supplier_id,
        )
        conn.commit()
    finally:
        conn.close()

    return analyze_invoice(settings, invoice_id, memory_enabled=True, log_recall=False)


def record_independent_verification(
    settings: Settings,
    invoice_id: int,
    method: str,
    notes: str,
) -> Dict[str, Any]:
    """Record trusted-contact verification to unlock Critical alerts."""
    if not method.strip() or not notes.strip():
        raise ValueError("Both verification method and confirmation notes are required.")

    conn = get_connection(settings.database_path)
    try:
        inv = conn.execute("SELECT * FROM invoices WHERE id = ?", (invoice_id,)).fetchone()
        if not inv:
            raise ValueError(f"Invoice #{invoice_id} not found")

        new_status = (
            ReviewStatus.PENDING_REVIEW.value
            if inv["status"] == ReviewStatus.VERIFICATION_REQUIRED.value
            else inv["status"]
        )
        conn.execute(
            """
            UPDATE invoices
            SET verified_by_method = ?, verified_notes = ?, status = ?, updated_at = ?
            WHERE id = ?
            """,
            (method.strip(), notes.strip(), new_status, _now_iso(), invoice_id),
        )
        _log_audit(
            conn,
            action="independent_verification_recorded",
            actor=settings.demo_reviewer_name,
            invoice_id=invoice_id,
            supplier_id=inv["supplier_id"],
            reason=notes.strip(),
            details={"method": method.strip()},
        )
        conn.commit()
    finally:
        conn.close()

    return analyze_invoice(settings, invoice_id, memory_enabled=True, log_recall=False)


def apply_review_decision(
    settings: Settings,
    invoice_id: int,
    decision: str,
    reason: Optional[str] = None,
    charge_type: Optional[str] = None,
    max_approved_amount: Optional[float] = None,
) -> Dict[str, Any]:
    """Apply human review decision, enforce workflow locks, update SQLite, and retain verified outcomes to Hindsight."""
    analysis = analyze_invoice(
        settings,
        invoice_id,
        memory_enabled=True,
        log_recall=False,
        include_explanation=False,
    )
    alerts = [DeterministicAlert(**a) for a in analysis["alerts"]]
    has_critical = any(a.severity == AlertSeverity.CRITICAL for a in alerts)
    has_non_info_alert = any(a.severity in (AlertSeverity.WARNING, AlertSeverity.CRITICAL) for a in alerts)

    if decision in ("approve", "approve_exception") and analysis["approval_blocked"]:
        raise ValueError("Approval is blocked until independent verification is recorded for Critical alerts.")

    if decision == "reject" and not (reason and reason.strip()):
        raise ValueError("A reason is required to reject an invoice.")

    if decision in ("approve", "approve_exception") and has_non_info_alert and not (reason and reason.strip()):
        raise ValueError("A reason is required to approve an invoice that has active alerts.")

    if decision == "approve_exception":
        if not (charge_type and charge_type.strip()) or max_approved_amount is None or max_approved_amount <= 0:
            raise ValueError("Approved exceptions require a charge_type, positive max_approved_amount, and reason.")

    conn = get_connection(settings.database_path)
    retain_status: Optional[str] = None
    retain_error: Optional[str] = None
    try:
        inv = conn.execute("SELECT * FROM invoices WHERE id = ?", (invoice_id,)).fetchone()
        if not inv:
            raise ValueError(f"Invoice #{invoice_id} not found")
        if inv["status"] in (ReviewStatus.APPROVED.value, ReviewStatus.REJECTED.value):
            raise ValueError(f"Invoice is already finalized as {inv['status']}.")

        sup = (
            conn.execute("SELECT * FROM suppliers WHERE id = ?", (inv["supplier_id"],)).fetchone()
            if inv["supplier_id"] is not None
            else None
        )
        now = _now_iso()

        if decision == "more_info":
            conn.execute(
                "UPDATE invoices SET status = ?, updated_at = ? WHERE id = ?",
                (ReviewStatus.MORE_INFO_REQUIRED.value, now, invoice_id),
            )
            _log_audit(
                conn,
                action="more_info_requested",
                actor=settings.demo_reviewer_name,
                invoice_id=invoice_id,
                supplier_id=inv["supplier_id"],
                reason=reason,
            )
            conn.commit()
            return {"status": ReviewStatus.MORE_INFO_REQUIRED.value, "retain_status": "not_retained_unreviewed"}

        if decision == "reject":
            conn.execute(
                "UPDATE invoices SET status = ?, exception_reason = ?, updated_at = ? WHERE id = ?",
                (ReviewStatus.REJECTED.value, reason.strip(), now, invoice_id),
            )
            _log_audit(
                conn,
                action="rejected",
                actor=settings.demo_reviewer_name,
                invoice_id=invoice_id,
                supplier_id=inv["supplier_id"],
                reason=reason.strip(),
            )
            if sup:
                content = (
                    f"REJECTED_EXCEPTION | Supplier: {sup['name']} | Invoice: {inv['invoice_number']} | "
                    f"Amount: {inv['total_amount']} {inv['currency']} | Date: {now[:10]} | "
                    f"Reviewer: {settings.demo_reviewer_name} | Reason: {reason.strip()} | Status: rejected_exception"
                )
                ok, err = retain_fact(
                    settings,
                    bank_id=sup["hindsight_bank_id"],
                    content=content,
                    tags=["rejected_exception", f"invoice:{inv['invoice_number']}"],
                    metadata={
                        "source": f"invoice:{inv['invoice_number']}",
                        "date": now[:10],
                        "reviewer": settings.demo_reviewer_name,
                        "status": "rejected_exception",
                    },
                    document_id=f"inv-{invoice_id}-rejected",
                )
                retain_status = "success" if ok else "failed"
                retain_error = err
                _record_memory_operation(
                    conn,
                    bank_id=sup["hindsight_bank_id"],
                    operation="retain",
                    status=retain_status,
                    supplier_id=int(sup["id"]),
                    invoice_id=invoice_id,
                    payload_summary=content,
                    recalled_summary="Rejected invoice recorded as labelled exception only.",
                    ai_explanation=analysis["ai_explanation"],
                    human_outcome=f"Rejected by {settings.demo_reviewer_name}: {reason.strip()}",
                    error_message=err,
                )
            conn.commit()
            return {"status": ReviewStatus.REJECTED.value, "retain_status": retain_status, "retain_error": retain_error}

        # Approve (normal or exception)
        is_exc = 1 if decision == "approve_exception" else 0
        conn.execute(
            """
            UPDATE invoices
            SET status = ?, is_exception = ?, exception_charge_type = ?,
                exception_max_amount = ?, exception_reason = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                ReviewStatus.APPROVED.value,
                is_exc,
                charge_type.strip().lower() if is_exc and charge_type else None,
                float(max_approved_amount) if is_exc and max_approved_amount is not None else None,
                reason.strip() if reason else None,
                now,
                invoice_id,
            ),
        )

        # Update verified supplier baseline if normal approval or newly verified change
        if sup and not is_exc:
            new_terms = inv["payment_terms"] or sup["verified_terms"]
            new_currency = inv["currency"] or sup["verified_currency"]
            new_bank_last4 = sup["verified_bank_last4"]
            new_bank_hash = sup["verified_bank_hash"]
            if inv["bank_hash"] and (sup["verified_bank_hash"] is None or inv["verified_by_method"]):
                new_bank_last4 = inv["bank_last4"]
                new_bank_hash = inv["bank_hash"]

            conn.execute(
                """
                UPDATE suppliers
                SET verified_terms = ?, verified_currency = ?, verified_bank_last4 = ?,
                    verified_bank_hash = ?, updated_at = ?
                WHERE id = ?
                """,
                (new_terms, new_currency, new_bank_last4, new_bank_hash, now, sup["id"]),
            )

        _log_audit(
            conn,
            action="approved_exception" if is_exc else "approved",
            actor=settings.demo_reviewer_name,
            invoice_id=invoice_id,
            supplier_id=inv["supplier_id"],
            reason=reason.strip() if reason else None,
            details={"charge_type": charge_type, "max_approved_amount": max_approved_amount} if is_exc else None,
        )

        if sup:
            if is_exc:
                content = (
                    f"APPROVED_EXCEPTION | charge_type={charge_type.strip().lower()} | "
                    f"max_approved_amount={float(max_approved_amount):.2f} | reason={reason.strip()} | "
                    f"Supplier: {sup['name']} | Invoice: {inv['invoice_number']} | Amount: {inv['total_amount']} {inv['currency']} | "
                    f"Date: {now[:10]} | Reviewer: {settings.demo_reviewer_name} | Status: approved_exception (not normal baseline)"
                )
                tags = ["approved_exception", f"charge:{charge_type.strip().lower()}"]
                meta = {
                    "source": f"invoice:{inv['invoice_number']}",
                    "date": now[:10],
                    "reviewer": settings.demo_reviewer_name,
                    "status": "approved_exception",
                    "charge_type": charge_type.strip().lower(),
                    "max_approved_amount": str(float(max_approved_amount)),
                    "reason": reason.strip(),
                }
            else:
                ver_note = (
                    f" | Verification method: {inv['verified_by_method']}"
                    if inv["verified_by_method"]
                    else ""
                )
                content = (
                    f"APPROVED_INVOICE | Supplier: {sup['name']} | Invoice: {inv['invoice_number']} | "
                    f"Amount: {inv['total_amount']} {inv['currency']} | Terms: {inv['payment_terms']} | "
                    f"Bank: ****{inv['bank_last4'] or 'XXXX'} | Date: {inv['invoice_date'] or now[:10]} | "
                    f"Reviewer: {settings.demo_reviewer_name}{ver_note} | Status: normal_history"
                )
                tags = ["approved_invoice", "normal_history"]
                meta = {
                    "source": f"invoice:{inv['invoice_number']}",
                    "date": inv["invoice_date"] or now[:10],
                    "reviewer": settings.demo_reviewer_name,
                    "status": "approved_normal",
                }

            ok, err = retain_fact(
                settings,
                bank_id=sup["hindsight_bank_id"],
                content=content,
                tags=tags,
                metadata=meta,
                document_id=f"inv-{invoice_id}-decision",
            )
            retain_status = "success" if ok else "failed"
            retain_error = err
            _record_memory_operation(
                conn,
                bank_id=sup["hindsight_bank_id"],
                operation="retain",
                status=retain_status,
                supplier_id=int(sup["id"]),
                invoice_id=invoice_id,
                payload_summary=content,
                recalled_summary=" | ".join(
                    f.get("text", "") for f in analysis.get("recalled_facts", [])[:2]
                )
                or "No prior facts recalled.",
                ai_explanation=analysis["ai_explanation"],
                human_outcome=(
                    f"Approved as Exception ({charge_type}, max {max_approved_amount}) by {settings.demo_reviewer_name}: {reason}"
                    if is_exc
                    else f"Approved by {settings.demo_reviewer_name}" + (f": {reason}" if reason else "")
                ),
                error_message=err,
            )

        conn.commit()
        return {"status": ReviewStatus.APPROVED.value, "retain_status": retain_status, "retain_error": retain_error}
    finally:
        conn.close()


def record_verified_supplier_change(
    settings: Settings,
    supplier_id: int,
    field_name: str,
    new_value: str,
    verification_method: str,
) -> Dict[str, Any]:
    """Record a verified supplier change (e.g., Net 30 -> Net 15) keeping old facts and marking current."""
    conn = get_connection(settings.database_path)
    try:
        sup = conn.execute("SELECT * FROM suppliers WHERE id = ?", (supplier_id,)).fetchone()
        if not sup:
            raise ValueError(f"Supplier #{supplier_id} not found")

        now = _now_iso()
        old_value = None
        if field_name == "verified_terms":
            old_value = sup["verified_terms"]
            conn.execute(
                "UPDATE suppliers SET verified_terms = ?, updated_at = ? WHERE id = ?",
                (new_value.strip(), now, supplier_id),
            )
        elif field_name == "verified_currency":
            old_value = sup["verified_currency"]
            conn.execute(
                "UPDATE suppliers SET verified_currency = ?, updated_at = ? WHERE id = ?",
                (new_value.strip().upper(), now, supplier_id),
            )
        elif field_name == "verified_bank":
            old_value = f"****{sup['verified_bank_last4']}" if sup["verified_bank_last4"] else None
            bank_hash = hash_bank_account(new_value, settings.bank_hash_secret)
            last4 = new_value.strip()[-4:]
            conn.execute(
                "UPDATE suppliers SET verified_bank_last4 = ?, verified_bank_hash = ?, updated_at = ? WHERE id = ?",
                (last4, bank_hash, now, supplier_id),
            )
            new_value = f"****{last4}"
        else:
            raise ValueError(f"Unsupported verified change field: {field_name}")

        _log_audit(
            conn,
            action="verified_supplier_change",
            actor=settings.demo_reviewer_name,
            supplier_id=supplier_id,
            reason=verification_method,
            details={"field": field_name, "old_value": old_value, "new_value": new_value},
        )

        content = (
            f"VERIFIED_SUPPLIER_CHANGE | Supplier: {sup['name']} | Field: {field_name} | "
            f"Current Verified Value: {new_value} | Previous Value (kept for history): {old_value or 'None'} | "
            f"Date: {now[:10]} | Reviewer: {settings.demo_reviewer_name} | Verification Method: {verification_method}"
        )
        ok, err = retain_fact(
            settings,
            bank_id=sup["hindsight_bank_id"],
            content=content,
            tags=["verified_change", f"field:{field_name}"],
            metadata={
                "source": "verified_supplier_change",
                "date": now[:10],
                "reviewer": settings.demo_reviewer_name,
                "verification_method": verification_method,
                "status": "current_verified",
            },
        )
        retain_status = "success" if ok else "failed"
        _record_memory_operation(
            conn,
            bank_id=sup["hindsight_bank_id"],
            operation="retain",
            status=retain_status,
            supplier_id=supplier_id,
            payload_summary=content,
            recalled_summary=f"Previous value retained in history: {old_value or 'None'}",
            ai_explanation=f"Verified supplier profile update for {field_name}; old facts preserved.",
            human_outcome=f"Verified by {settings.demo_reviewer_name} ({verification_method}): {new_value}",
            error_message=err,
        )
        conn.commit()
        return {"retain_status": retain_status, "retain_error": err, "old_value": old_value, "new_value": new_value}
    finally:
        conn.close()


def list_suppliers_summary(settings: Settings) -> List[Dict[str, Any]]:
    conn = get_connection(settings.database_path)
    try:
        rows = conn.execute("SELECT * FROM suppliers ORDER BY name ASC").fetchall()
        out = []
        for s in rows:
            invs = conn.execute(
                """
                SELECT total_amount, invoice_date, is_exception, status
                FROM invoices WHERE supplier_id = ?
                ORDER BY invoice_date ASC
                """,
                (s["id"],),
            ).fetchall()
            approved = [r for r in invs if r["status"] == ReviewStatus.APPROVED.value]
            normal_amounts = [
                float(r["total_amount"])
                for r in approved
                if r["is_exception"] == 0 and r["total_amount"] is not None
            ]
            exc_count = sum(1 for r in invs if r["is_exception"] == 1 or r["status"] == ReviewStatus.REJECTED.value)
            normal_dates = []
            for r in approved:
                if r["is_exception"] == 0 and r["invoice_date"]:
                    try:
                        normal_dates.append(datetime.strptime(str(r["invoice_date"])[:10], "%Y-%m-%d").date())
                    except ValueError:
                        pass
            normal_dates.sort()
            gaps = [(normal_dates[i] - normal_dates[i - 1]).days for i in range(1, len(normal_dates)) if (normal_dates[i] - normal_dates[i - 1]).days > 0]
            freq_label = f"Every ~{int(round(median(gaps)))} days" if gaps else "Insufficient history"
            out.append(
                {
                    "id": int(s["id"]),
                    "name": s["name"],
                    "normalized_name": s["normalized_name"],
                    "hindsight_bank_id": s["hindsight_bank_id"],
                    "verified_terms": s["verified_terms"],
                    "verified_currency": s["verified_currency"],
                    "verified_bank_last4": s["verified_bank_last4"],
                    "trusted_contact": s["trusted_contact"],
                    "typical_median_amount": round(median(normal_amounts), 2) if normal_amounts else None,
                    "billing_frequency": freq_label,
                    "approved_count": len(approved),
                    "exceptions_count": exc_count,
                }
            )
        return out
    finally:
        conn.close()


def get_supplier_detail(settings: Settings, supplier_id: int) -> Dict[str, Any]:
    conn = get_connection(settings.database_path)
    try:
        s = conn.execute("SELECT * FROM suppliers WHERE id = ?", (supplier_id,)).fetchone()
        if not s:
            raise ValueError(f"Supplier #{supplier_id} not found")
        invs = conn.execute(
            """
            SELECT id, invoice_number, invoice_date, total_amount, currency, status, is_exception, exception_reason
            FROM invoices WHERE supplier_id = ?
            ORDER BY invoice_date DESC, id DESC
            """,
            (supplier_id,),
        ).fetchall()
        mem_ops = conn.execute(
            """
            SELECT id, operation, status, payload_summary, recalled_summary, error_message, created_at
            FROM memory_operations WHERE supplier_id = ?
            ORDER BY id DESC LIMIT 30
            """,
            (supplier_id,),
        ).fetchall()
    finally:
        conn.close()

    recall_res = recall_supplier_memory(
        settings,
        bank_id=s["hindsight_bank_id"],
        query="All verified supplier terms, bank account, normal baseline, changes, and exceptions",
    )
    return {
        "supplier": {
            "id": int(s["id"]),
            "name": s["name"],
            "normalized_name": s["normalized_name"],
            "hindsight_bank_id": s["hindsight_bank_id"],
            "verified_terms": s["verified_terms"],
            "verified_currency": s["verified_currency"],
            "verified_bank_last4": s["verified_bank_last4"],
            "trusted_contact": s["trusted_contact"],
        },
        "invoices": [dict(r) for r in invs],
        "recalled_facts": recall_res.facts,
        "recall_succeeded": recall_res.succeeded,
        "recall_error": recall_res.error_message,
        "memory_operations": [dict(m) for m in mem_ops],
    }


def list_memory_operations(settings: Settings) -> Dict[str, Any]:
    conn = get_connection(settings.database_path)
    try:
        rows = conn.execute(
            """
            SELECT m.*, s.name AS supplier_name, i.invoice_number, i.status AS invoice_status
            FROM memory_operations m
            LEFT JOIN suppliers s ON m.supplier_id = s.id
            LEFT JOIN invoices i ON m.invoice_id = i.id
            ORDER BY m.id DESC
            LIMIT 100
            """
        ).fetchall()
        events = [dict(r) for r in rows]
        counts = {
            "retained_success": sum(1 for e in events if e["operation"] == "retain" and e["status"] == "success"),
            "recall_success": sum(1 for e in events if e["operation"] == "recall" and e["status"] == "success"),
            "reflect_success": sum(1 for e in events if e["operation"] == "reflect" and e["status"] == "success"),
            "failed_count": sum(1 for e in events if e["status"] == "failed"),
        }
        return {"counts": counts, "events": events}
    finally:
        conn.close()


def retry_failed_retain(settings: Settings, operation_id: int) -> Dict[str, Any]:
    conn = get_connection(settings.database_path)
    try:
        row = conn.execute("SELECT * FROM memory_operations WHERE id = ?", (operation_id,)).fetchone()
        if not row:
            raise ValueError(f"Memory operation #{operation_id} not found")
        if row["operation"] != "retain":
            raise ValueError("Only retain operations can be retried.")
        if not row["payload_summary"]:
            raise ValueError("No payload summary recorded to retry.")

        ok, err = retain_fact(
            settings,
            bank_id=row["bank_id"],
            content=row["payload_summary"],
            tags=["retry_retain"],
            metadata={"source": f"retry_operation:{operation_id}", "status": "retried"},
        )
        new_status = "success" if ok else "failed"
        conn.execute(
            "UPDATE memory_operations SET status = ?, error_message = ? WHERE id = ?",
            (new_status, err, operation_id),
        )
        conn.commit()
        return {"id": operation_id, "status": new_status, "error_message": err}
    finally:
        conn.close()


def run_supplier_reflect(
    settings: Settings,
    supplier_id: int,
    query: str,
) -> Dict[str, Any]:
    """Run Hindsight Reflect on a supplier's memory bank and log the operation."""
    conn = get_connection(settings.database_path)
    try:
        sup = conn.execute("SELECT * FROM suppliers WHERE id = ?", (supplier_id,)).fetchone()
        if not sup:
            raise ValueError(f"Supplier #{supplier_id} not found")
        bank_id = sup["hindsight_bank_id"]
        sup_name = sup["name"]
    finally:
        conn.close()

    ok, reflection_text, err = reflect_supplier_memory(settings, bank_id=bank_id, query=query)

    conn = get_connection(settings.database_path)
    try:
        _record_memory_operation(
            conn,
            bank_id=bank_id,
            operation="reflect",
            status="success" if ok else "failed",
            supplier_id=supplier_id,
            payload_summary=query,
            recalled_summary=f"Reflection over supplier bank {bank_id}",
            ai_explanation=reflection_text if ok else None,
            human_outcome="P1 Hindsight Reflect insight (advisory only).",
            error_message=err,
        )
        conn.commit()
    finally:
        conn.close()

    return {
        "supplier_id": supplier_id,
        "supplier_name": sup_name,
        "bank_id": bank_id,
        "query": query,
        "succeeded": ok,
        "reflection": reflection_text,
        "error_message": err,
    }


def get_dashboard_summary(settings: Settings) -> Dict[str, Any]:
    """Compute dashboard counts and per-currency totals (never summing different currencies)."""
    conn = get_connection(settings.database_path)
    try:
        invoices = conn.execute(
            """
            SELECT i.id, i.invoice_number, i.invoice_date, i.total_amount, i.currency,
                   i.status, i.is_exception, s.name AS supplier_name
            FROM invoices i
            LEFT JOIN suppliers s ON i.supplier_id = s.id
            ORDER BY i.id DESC
            """
        ).fetchall()
        suppliers_count = conn.execute("SELECT COUNT(*) AS cnt FROM suppliers").fetchone()["cnt"]
        mem_rows = conn.execute("SELECT operation, status FROM memory_operations").fetchall()
    finally:
        conn.close()

    status_counts = {
        "total_invoices": len(invoices),
        "pending_review": 0,
        "verification_required": 0,
        "more_info_required": 0,
        "approved": 0,
        "rejected": 0,
        "exceptions_approved": 0,
    }
    by_currency: Dict[str, Dict[str, Any]] = {}

    for r in invoices:
        st = r["status"]
        if st == ReviewStatus.PENDING_REVIEW.value:
            status_counts["pending_review"] += 1
        elif st == ReviewStatus.VERIFICATION_REQUIRED.value:
            status_counts["verification_required"] += 1
        elif st == ReviewStatus.MORE_INFO_REQUIRED.value:
            status_counts["more_info_required"] += 1
        elif st == ReviewStatus.APPROVED.value:
            status_counts["approved"] += 1
            if r["is_exception"] == 1:
                status_counts["exceptions_approved"] += 1
        elif st == ReviewStatus.REJECTED.value:
            status_counts["rejected"] += 1

        cur = (r["currency"] or "UNSPECIFIED").upper()
        if cur not in by_currency:
            by_currency[cur] = {
                "currency": cur,
                "approved_total": 0.0,
                "pending_total": 0.0,
                "rejected_total": 0.0,
                "invoice_count": 0,
            }
        by_currency[cur]["invoice_count"] += 1
        amt = float(r["total_amount"] or 0.0)
        if st == ReviewStatus.APPROVED.value:
            by_currency[cur]["approved_total"] = round(by_currency[cur]["approved_total"] + amt, 2)
        elif st == ReviewStatus.REJECTED.value:
            by_currency[cur]["rejected_total"] = round(by_currency[cur]["rejected_total"] + amt, 2)
        else:
            by_currency[cur]["pending_total"] = round(by_currency[cur]["pending_total"] + amt, 2)

    retain_total = sum(1 for m in mem_rows if m["operation"] == "retain")
    retain_ok = sum(1 for m in mem_rows if m["operation"] == "retain" and m["status"] == "success")
    recall_ok = sum(1 for m in mem_rows if m["operation"] == "recall" and m["status"] == "success")

    return {
        "counts": {
            **status_counts,
            "suppliers_count": int(suppliers_count),
            "retain_success": retain_ok,
            "retain_total": retain_total,
            "recall_success": recall_ok,
        },
        "currency_totals": list(by_currency.values()),
        "recent_invoices": [dict(r) for r in invoices[:8]],
    }


def list_active_alerts(settings: Settings) -> List[Dict[str, Any]]:
    """Aggregate deterministic alerts across all unfinalized invoices."""
    conn = get_connection(settings.database_path)
    try:
        rows = conn.execute(
            """
            SELECT i.id, i.invoice_number, i.status, i.total_amount, i.currency, s.name AS supplier_name
            FROM invoices i
            LEFT JOIN suppliers s ON i.supplier_id = s.id
            WHERE i.status NOT IN ('Approved', 'Rejected')
            ORDER BY i.id DESC
            """
        ).fetchall()
    finally:
        conn.close()

    aggregated: List[Dict[str, Any]] = []
    for r in rows:
        analysis = analyze_invoice(
            settings,
            int(r["id"]),
            memory_enabled=True,
            log_recall=False,
            include_explanation=False,
        )
        for alert in analysis["alerts"]:
            aggregated.append(
                {
                    "invoice_id": int(r["id"]),
                    "invoice_number": r["invoice_number"],
                    "supplier_name": r["supplier_name"],
                    "invoice_status": r["status"],
                    "total_amount": r["total_amount"],
                    "currency": r["currency"],
                    **alert,
                }
            )

    severity_rank = {"Critical": 0, "Warning": 1, "Info": 2}
    aggregated.sort(key=lambda a: (severity_rank.get(a["severity"], 3), -a["invoice_id"]))
    return aggregated
