import os
from functools import lru_cache

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

UNSAFE_JWT_SECRETS = {"", "dev-only-change-me", "replace-with-a-long-random-secret"}
LOCAL_PUBLIC_URL = "http://localhost:3000"
LOCAL_STORAGE_DIRS = {"./storage", "storage"}
VERCEL_AUDIO_LIMIT_BYTES = 4 * 1024 * 1024


def normalize_database_url(url: str) -> str:
    value = (url or "").strip()
    if value.startswith("postgres://"):
        value = "postgresql://" + value[len("postgres://") :]
    if value.startswith("postgresql+psycopg2://"):
        value = "postgresql+psycopg://" + value[len("postgresql+psycopg2://") :]
    elif value.startswith("postgresql://"):
        value = "postgresql+psycopg://" + value[len("postgresql://") :]
    return value


def _https_origin(value: str) -> str:
    host = value.strip().rstrip("/")
    if host.startswith("http://") or host.startswith("https://"):
        return host
    return f"https://{host}"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "LEO"
    app_env: str = "development"
    api_prefix: str = "/api"

    database_url: str = "postgresql+psycopg://leo:leo@localhost:5432/leo"
    database_url_unpooled: str = ""
    test_database_url: str = "postgresql+psycopg://leo:leo@localhost:5432/leo_test"
    redis_url: str = "redis://localhost:6379/0"

    jwt_secret: str = "dev-only-change-me"
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 30
    refresh_token_days: int = 14

    cors_origins: str = "http://localhost:3000"

    storage_backend: str = "local"
    storage_dir: str = "./storage"
    max_upload_bytes: int = 26_214_400

    s3_endpoint_url: str = "http://localhost:9000"
    s3_access_key: str = "leo"
    s3_secret_key: str = "leo-secret"
    s3_bucket: str = "leo"
    s3_region: str = "us-east-1"

    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = "http://localhost:8000/api/auth/google/callback"

    # openai | anthropic | groq | xai | openai-compatible | local
    ai_provider: str = "openai-compatible"
    ai_api_key: str = ""
    ai_base_url: str = "https://api.openai.com/v1"
    ai_model: str = "gpt-4o-mini"
    embedding_model: str = "text-embedding-3-small"
    embedding_provider: str = "auto"

    transcription_provider: str = "openai-compatible"
    transcription_api_key: str = ""
    transcription_base_url: str = ""
    transcription_model: str = "whisper-1"
    transcription_timeout_seconds: float = 90
    transcription_max_bytes: int = 26_214_400
    transcription_rate_limit: int = 20
    transcription_rate_window_seconds: int = 3600

    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from: str = ""
    app_public_url: str = "http://localhost:3000"
    pdf_font_path: str = ""

    @model_validator(mode="after")
    def apply_hosted_runtime(self) -> "Settings":
        hosted_url = (
            os.getenv("DATABASE_URL")
            or os.getenv("POSTGRES_URL")
            or os.getenv("POSTGRES_PRISMA_URL")
            or os.getenv("POSTGRES_URL_NON_POOLING")
        )
        if not os.getenv("DATABASE_URL") and hosted_url:
            self.database_url = hosted_url
        self.database_url = normalize_database_url(self.database_url)
        self.database_url_unpooled = normalize_database_url(
            self.database_url_unpooled or os.getenv("POSTGRES_URL_NON_POOLING", "")
        )
        self.test_database_url = normalize_database_url(self.test_database_url)

        vercel_host = os.getenv("VERCEL_PROJECT_PRODUCTION_URL") or os.getenv("VERCEL_URL")
        if vercel_host and self.app_public_url == LOCAL_PUBLIC_URL:
            self.app_public_url = _https_origin(vercel_host)

        if os.getenv("VERCEL") and self.storage_backend == "local" and self.storage_dir in LOCAL_STORAGE_DIRS:
            self.storage_dir = "/tmp/leo-storage"

        if (os.getenv("VERCEL") or self.app_env == "production") and self.jwt_secret in UNSAFE_JWT_SECRETS:
            raise ValueError("JWT_SECRET must be set to a unique production secret")
        return self

    @property
    def cors_origin_list(self) -> list[str]:
        origins = [item.strip().rstrip("/") for item in self.cors_origins.split(",") if item.strip()]
        for candidate in (
            self.app_public_url,
            os.getenv("VERCEL_PROJECT_PRODUCTION_URL"),
            os.getenv("VERCEL_URL"),
            os.getenv("VERCEL_BRANCH_URL"),
        ):
            if not candidate:
                continue
            origin = _https_origin(candidate)
            if origin not in origins:
                origins.append(origin)
        return origins

    @property
    def google_oauth_configured(self) -> bool:
        return bool(self.google_client_id and self.google_client_secret)

    @property
    def ai_configured(self) -> bool:
        return bool(self.ai_api_key.strip())

    @property
    def transcription_key(self) -> str:
        if self.transcription_api_key.strip():
            return self.transcription_api_key.strip()
        if self.ai_provider == "anthropic":
            return ""
        return self.ai_api_key.strip()

    @property
    def transcription_url(self) -> str:
        base = self.transcription_base_url.strip()
        if not base and self.ai_provider != "anthropic":
            base = self.ai_base_url.strip()
        return base.rstrip("/")

    @property
    def transcription_limit_bytes(self) -> int:
        limit = max(1, min(self.transcription_max_bytes, self.max_upload_bytes))
        if os.getenv("VERCEL"):
            # Vercel rejects request bodies above about 4.5 MB.
            limit = min(limit, VERCEL_AUDIO_LIMIT_BYTES)
        return limit

    @property
    def transcription_configured(self) -> bool:
        if self.transcription_provider.strip().lower() in {"none", "off", "disabled"}:
            return False
        return bool(self.transcription_key and self.transcription_url)

    @property
    def smtp_configured(self) -> bool:
        return bool(self.smtp_host and self.smtp_from)

    @property
    def file_uploads_enabled(self) -> bool:
        if os.getenv("VERCEL") and self.storage_backend != "s3":
            return False
        return True

    @property
    def audio_storage_enabled(self) -> bool:
        if not self.file_uploads_enabled:
            return False
        if self.storage_backend == "s3":
            return bool(self.s3_bucket.strip() and self.s3_access_key.strip() and self.s3_secret_key.strip())
        return self.storage_backend == "local"


@lru_cache
def get_settings() -> Settings:
    return Settings()
