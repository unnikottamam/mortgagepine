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
    # Client-portal email magic link + session lifetimes.
    portal_magic_link_minutes: int = 15
    portal_session_minutes: int = 240  # 4h
    # Web app origin, used to build emailed portal magic links.
    web_base_url: str = "http://app.localhost:3900"

    # Email (Resend — free tier; blank = log to console in dev).
    resend_api_key: str = ""
    email_from: str = "MortgagePine <noreply@mortgagepine.com>"

    # SMS (Twilio; blank = log to console in dev, like the email adapter).
    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_from_number: str = ""  # e.g. "+15551234567"

    @property
    def sms_enabled(self) -> bool:
        return bool(self.twilio_account_sid and self.twilio_auth_token and self.twilio_from_number)

    # Claude vision for document extraction (Phase 6).
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-opus-5-5"
    documents_dir: str = ".uploads"  # local dev store; prod uses Cloudflare R2

    # Document storage — Cloudflare R2 (S3-compatible). Blank => local filesystem.
    r2_account_id: str = ""
    r2_access_key_id: str = ""
    r2_secret_access_key: str = ""
    r2_bucket: str = ""
    r2_endpoint: str = ""  # optional explicit endpoint; else derived from account id
    r2_signed_url_ttl: int = 900  # presigned GET lifetime, seconds (15 min)
    # Optional app-layer encryption at rest (base64 Fernet key). When set, files are
    # encrypted before upload and streamed/decrypted through the API (no direct URLs).
    documents_encryption_key: str = ""

    @property
    def storage_backend(self) -> str:
        required = (self.r2_account_id or self.r2_endpoint, self.r2_access_key_id,
                    self.r2_secret_access_key, self.r2_bucket)
        return "r2" if all(required) else "local"

    @property
    def documents_encrypted(self) -> bool:
        return bool(self.documents_encryption_key)

    # Regulated integrations (Phase 7) — blank until contracts are in place.
    credit_bureau_provider: str = ""
    lender_network_provider: str = ""

    # Kafka event backbone (see docs/kafka.md). Blank => events are logged, not
    # published (dev, mirrors the email.py "no RESEND_API_KEY" fallback), so the
    # feature is self-contained and verifiable without a broker. No PII in payloads.
    kafka_bootstrap_servers: str = ""  # e.g. "localhost:9092"
    kafka_client_id: str = "mgeneral-api"
    kafka_topic_prefix: str = ""  # e.g. "mgeneral.prod." in prod

    @property
    def kafka_enabled(self) -> bool:
        return bool(self.kafka_bootstrap_servers)


settings = Settings()
