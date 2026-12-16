"""Application settings loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Hindsight Cloud
    hindsight_api_key: str = ""
    hindsight_base_url: str = "https://api.hindsight.vectorize.io"
    hindsight_bank_prefix: str = "vendormemory-demo"

    # Primary LLM: Google AI Studio
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"

    # Backup LLM: Z.ai
    zai_api_key: str = ""
    zai_base_url: str = "https://api.z.ai/api/paas/v4"
    zai_model: str = "glm-4.5-flash"

    # Security & Storage
    bank_hash_secret: str = "dev-only-change-before-production"
    database_path: str = "backend/data/vendormemory.db"
    upload_dir: str = "backend/uploads"

    # App Behavior & Deployment
    demo_reviewer_name: str = "Priya Nair (AP Lead)"
    app_env: str = "development"
    frontend_origin: str = "http://localhost:5173"
    shared_access_password: str = ""

    def ensure_directories(self) -> None:
        Path(self.database_path).parent.mkdir(parents=True, exist_ok=True)
        Path(self.upload_dir).mkdir(parents=True, exist_ok=True)


@lru_cache
def get_settings() -> Settings:
    return Settings()
