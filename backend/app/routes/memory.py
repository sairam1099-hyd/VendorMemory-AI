"""Memory Center timeline, Hindsight Reflect, and retain retry endpoints."""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.core.config import Settings, get_settings
from app.services.invoice_service import (
    list_memory_operations,
    retry_failed_retain,
    run_supplier_reflect,
)

router = APIRouter(prefix="/api/memory", tags=["memory"])


class ReflectPayload(BaseModel):
    supplier_id: int
    query: str = "Summarize verified baseline terms, payment patterns, and approved or rejected exceptions."


@router.get("/logs")
@router.get("/events")
def get_memory_logs(settings: Settings = Depends(get_settings)) -> dict:
    return list_memory_operations(settings)


@router.post("/retry/{operation_id}")
def retry_memory_retain(operation_id: int, settings: Settings = Depends(get_settings)) -> dict:
    try:
        return retry_failed_retain(settings, operation_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/reflect")
def reflect_memory(payload: ReflectPayload, settings: Settings = Depends(get_settings)) -> dict:
    try:
        return run_supplier_reflect(settings, supplier_id=payload.supplier_id, query=payload.query)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
