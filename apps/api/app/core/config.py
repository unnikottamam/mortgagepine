from __future__ import annotations

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """App configuration, read from environment / .env. See .env.example."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: str = "development"

    # Postgres (Canadian region in prod — see PLAN.md §7.1).
    database_url: str = "postgresql+psycopg://mgeneral:mgeneral@localhost:5432/mgeneral"

    # Celery broker/result backend (Redis).
    redis_url: str = "redis://localhost:6379/0"

    # CORS: the Next.js frontend origins allowed to call this API.
    cors_origins: list[str] = [
        "http://localhost:3000",
        "http://app.localhost:3000",
    ]

    # Claude vision for document extraction (Phase 6).
    anthropic_api_key: str = ""

    # Regulated integrations (Phase 7) — blank until contracts are in place.
    credit_bureau_provider: str = ""
    lender_network_provider: str = ""


settings = Settings()
