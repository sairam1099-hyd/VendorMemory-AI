"""FastAPI application entrypoint for VendorMemory AI (all business logic lives in services/)."""

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.database.db import init_db
from app.routes import health, invoices, memory, suppliers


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
        version="0.1.0",
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.frontend_origin, "http://127.0.0.1:5173"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(health.router)
    app.include_router(invoices.router)
    app.include_router(suppliers.router)
    app.include_router(memory.router)
    return app


app = create_app()
