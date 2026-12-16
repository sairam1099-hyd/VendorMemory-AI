"""Health and readiness endpoints (never exposes secret keys)."""

from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.database.db import get_connection

router = APIRouter(prefix="/api/health", tags=["health"])


@router.get("")
def health_check(settings: Settings = Depends(get_settings)) -> dict:
    db_ok = False
    try:
        conn = get_connection(settings.database_path)
        conn.execute("SELECT 1").fetchone()
        conn.close()
        db_ok = True
    except Exception:
        db_ok = False

    return {
        "status": "ok" if db_ok else "degraded",
        "sqlite_connected": db_ok,
        "hindsight_configured": bool(settings.hindsight_api_key),
        "gemini_configured": bool(settings.gemini_api_key),
        "zai_configured": bool(settings.zai_api_key),
        "reviewer": settings.demo_reviewer_name,
    }
