"""Supplier directory, profile, and verified change endpoints."""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.core.config import Settings, get_settings
from app.services.invoice_service import (
    get_supplier_detail,
    list_suppliers_summary,
    record_verified_supplier_change,
)

router = APIRouter(prefix="/api/suppliers", tags=["suppliers"])


class VerifiedChangePayload(BaseModel):
    field_name: str  # verified_terms | verified_currency | verified_bank
    new_value: str
    verification_method: str


@router.get("")
def get_suppliers(settings: Settings = Depends(get_settings)) -> dict:
    return {"suppliers": list_suppliers_summary(settings)}


@router.get("/{supplier_id}")
def get_supplier(supplier_id: int, settings: Settings = Depends(get_settings)) -> dict:
    try:
        return get_supplier_detail(settings, supplier_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/{supplier_id}/verified-change")
def post_verified_change(
    supplier_id: int,
    payload: VerifiedChangePayload,
    settings: Settings = Depends(get_settings),
) -> dict:
    try:
        return record_verified_supplier_change(
            settings,
            supplier_id=supplier_id,
            field_name=payload.field_name,
            new_value=payload.new_value,
            verification_method=payload.verification_method,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
