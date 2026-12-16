"""P1 Dashboard and Alerts aggregation routes."""

from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.services.invoice_service import get_dashboard_summary, list_active_alerts

router = APIRouter(prefix="/api", tags=["dashboard"])


@router.get("/dashboard")
def dashboard_summary(settings: Settings = Depends(get_settings)) -> dict:
    return get_dashboard_summary(settings)


@router.get("/alerts")
def active_alerts(settings: Settings = Depends(get_settings)) -> dict:
    return {"alerts": list_active_alerts(settings)}
