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
    # Run tasks inline instead of via the broker (dev without a worker).
    celery_eager: bool = False

    # CORS: the Next.js frontend origins allowed to call this API.
    cors_origins: list[str] = [
        "http://localhost:3000",
        "http://app.localhost:3000",
    ]

    # Auth (JWT). Override jwt_secret in every non-dev environment.
    jwt_secret: str = "dev-insecure-change-me-min-32-bytes-long-000"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 12  # 12h

    # Email (Resend — free tier; blank = log to console in dev).
    resend_api_key: str = ""
    email_from: str = "Lendbridge <noreply@lendbridge.app>"

    # Claude vision for document extraction (Phase 6).
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-opus-5-5"
    documents_dir: str = ".uploads"  # local dev store; prod uses Cloudflare R2

    # Regulated integrations (Phase 7) — blank until contracts are in place.
    credit_bureau_provider: str = ""
    lender_network_provider: str = ""


settings = Settings()
