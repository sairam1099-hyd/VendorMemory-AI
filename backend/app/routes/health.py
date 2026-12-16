"""Health, configuration thresholds, and safe demo reset endpoints (never exposes secret keys)."""

from fastapi import APIRouter, Depends, HTTPException

from app.core.config import Settings, get_settings
from app.core.thresholds import (
    AMOUNT_DEVIATION_RATIO,
    AMOUNT_MIN_HISTORY_COUNT,
    ARITHMETIC_TOLERANCE,
    FREQUENCY_DEVIATION_RATIO,
    FREQUENCY_MIN_HISTORY_COUNT,
    MAX_UPLOAD_BYTES,
)
from app.database.db import get_connection
from app.services.pdf_extractor import is_tesseract_available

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
        "hindsight_base_url": settings.hindsight_base_url,
        "hindsight_bank_prefix": settings.hindsight_bank_prefix,
        "gemini_configured": bool(settings.gemini_api_key),
        "gemini_model": settings.gemini_model,
        "zai_configured": bool(settings.zai_api_key),
        "zai_model": settings.zai_model,
        "ocr_available": is_tesseract_available(),
        "reviewer": settings.demo_reviewer_name,
        "thresholds": {
            "amount_deviation_pct": int(AMOUNT_DEVIATION_RATIO * 100),
            "amount_min_history": AMOUNT_MIN_HISTORY_COUNT,
            "frequency_deviation_pct": int(FREQUENCY_DEVIATION_RATIO * 100),
            "frequency_min_history": FREQUENCY_MIN_HISTORY_COUNT,
            "arithmetic_tolerance": ARITHMETIC_TOLERANCE,
            "max_upload_mb": int(MAX_UPLOAD_BYTES / (1024 * 1024)),
        },
    }


@router.post("/demo-reset")
def reset_and_seed_demo() -> dict:
    """Safely reset ONLY this project's demo SQLite DB & demo Hindsight banks, then re-seed."""
    try:
        import seed_demo

        seed_demo.generate_sample_pdfs()
        seed_demo.reset_demo_state()
        seed_demo.seed_demo_data()
        return {"status": "ok", "message": "Demo SQLite and Hindsight demo banks reset and seeded."}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Demo reset failed: {exc}") from exc
