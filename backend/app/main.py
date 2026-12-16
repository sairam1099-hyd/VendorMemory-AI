"""FastAPI application entrypoint for VendorMemory AI (all business logic lives in services/)."""

from contextlib import asynccontextmanager
import hmac
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import get_settings
from app.database.db import init_db
from app.routes import dashboard, health, invoices, memory, suppliers


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    settings.ensure_directories()
    init_db(settings.database_path)
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="VendorMemory AI API",
        version="0.2.0",
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.frontend_origin, "http://127.0.0.1:5173"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def shared_password_gate(request: Request, call_next):
        """Optional server-side shared password check for online deployments (never stored in frontend)."""
        expected = settings.shared_access_password.strip()
        if expected and request.url.path.startswith("/api") and request.url.path != "/api/health":
            provided = request.headers.get("X-Access-Password", "")
            if not hmac.compare_digest(provided, expected):
                return JSONResponse(status_code=401, content={"detail": "Shared access password required."})
        return await call_next(request)
    app.include_router(health.router)
    app.include_router(dashboard.router)
    app.include_router(invoices.router)
    app.include_router(suppliers.router)
    app.include_router(memory.router)
    return app


app = create_app()
