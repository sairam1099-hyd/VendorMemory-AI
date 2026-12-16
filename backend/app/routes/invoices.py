"""Invoice upload, extraction, Memory ON/OFF analysis, verification, and review decision routes."""

from pathlib import Path
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel

from app.core.config import Settings, get_settings
from app.database.db import get_connection
from app.services.invoice_service import (
    DuplicateFileError,
    analyze_invoice,
    apply_review_decision,
    process_uploaded_invoice,
    record_independent_verification,
    update_invoice_fields,
)
from app.services.pdf_extractor import PdfExtractionError

router = APIRouter(prefix="/api/invoices", tags=["invoices"])


class InvoiceUpdatePayload(BaseModel):
    supplier_name: Optional[str] = None
    confirmed_supplier_id: Optional[int] = None
    create_new_supplier: Optional[bool] = None
    invoice_number: Optional[str] = None
    invoice_date: Optional[str] = None
    due_date: Optional[str] = None
    currency: Optional[str] = None
    payment_terms: Optional[str] = None
    subtotal: Optional[float] = None
    tax_amount: Optional[float] = None
    total_amount: Optional[float] = None
    bank_last4: Optional[str] = None
    new_bank_account: Optional[str] = None
    line_items: Optional[List[Dict[str, Any]]] = None


class AnalyzePayload(BaseModel):
    memory_enabled: bool = True


class VerificationPayload(BaseModel):
    method: str
    notes: str


class DecisionPayload(BaseModel):
    decision: str  # approve | approve_exception | more_info | reject
    reason: Optional[str] = None
    charge_type: Optional[str] = None
    max_approved_amount: Optional[float] = None


@router.get("")
def list_invoices(settings: Settings = Depends(get_settings)) -> dict:
    conn = get_connection(settings.database_path)
    try:
        rows = conn.execute(
            """
            SELECT i.id, i.invoice_number, i.invoice_date, i.due_date, i.total_amount,
                   i.currency, i.payment_terms, i.status, i.is_exception, i.file_name,
                   i.bank_last4, i.created_at, s.name AS supplier_name
            FROM invoices i
            LEFT JOIN suppliers s ON i.supplier_id = s.id
            ORDER BY i.id DESC
            """
        ).fetchall()
        return {"invoices": [dict(r) for r in rows]}
    finally:
        conn.close()


@router.post("/upload")
async def upload_invoice(
    file: UploadFile = File(...),
    settings: Settings = Depends(get_settings),
) -> dict:
    content = await file.read()
    try:
        return process_uploaded_invoice(settings, file.filename or "invoice.pdf", content)
    except DuplicateFileError as exc:
        raise HTTPException(
            status_code=409,
            detail={
                "message": str(exc),
                "existing_invoice_id": exc.existing_invoice_id,
                "invoice_number": exc.invoice_number,
            },
        ) from exc
    except PdfExtractionError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Invoice processing error: {exc}") from exc


@router.get("/{invoice_id}/analysis")
def get_invoice_analysis(
    invoice_id: int,
    memory: bool = Query(default=True),
    settings: Settings = Depends(get_settings),
) -> dict:
    try:
        return analyze_invoice(settings, invoice_id, memory_enabled=memory, log_recall=memory)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/{invoice_id}/analyze")
def post_invoice_analysis(
    invoice_id: int,
    payload: AnalyzePayload,
    settings: Settings = Depends(get_settings),
) -> dict:
    try:
        return analyze_invoice(
            settings,
            invoice_id,
            memory_enabled=payload.memory_enabled,
            log_recall=payload.memory_enabled,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/{invoice_id}/pdf")
def get_invoice_pdf(invoice_id: int, settings: Settings = Depends(get_settings)):
    conn = get_connection(settings.database_path)
    try:
        row = conn.execute("SELECT file_path, file_name FROM invoices WHERE id = ?", (invoice_id,)).fetchone()
    finally:
        conn.close()
    if not row:
        raise HTTPException(status_code=404, detail=f"Invoice #{invoice_id} not found")
    path = Path(row["file_path"])
    if not path.exists():
        raise HTTPException(status_code=404, detail="Seeded baseline record has no uploaded PDF file on disk.")
    return FileResponse(path, media_type="application/pdf", filename=row["file_name"])


@router.put("/{invoice_id}")
def edit_invoice(
    invoice_id: int,
    payload: InvoiceUpdatePayload,
    settings: Settings = Depends(get_settings),
) -> dict:
    try:
        return update_invoice_fields(settings, invoice_id, payload.model_dump(exclude_unset=True))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/{invoice_id}/verify")
def verify_invoice(
    invoice_id: int,
    payload: VerificationPayload,
    settings: Settings = Depends(get_settings),
) -> dict:
    try:
        return record_independent_verification(settings, invoice_id, payload.method, payload.notes)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/{invoice_id}/decision")
def decide_invoice(
    invoice_id: int,
    payload: DecisionPayload,
    settings: Settings = Depends(get_settings),
) -> dict:
    try:
        return apply_review_decision(
            settings,
            invoice_id,
            decision=payload.decision,
            reason=payload.reason,
            charge_type=payload.charge_type,
            max_approved_amount=payload.max_approved_amount,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
