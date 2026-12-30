"""Deploy-step Alembic migrations over a direct (non-pooled) database connection.

Run with ``python -m app.core.migrate``. The API never migrates on startup.
"""

import os
import sys
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy.engine import make_url

from app.core.config import Settings, get_settings

# Transaction-scoped lock. Distinct from the session lock id (87231401) that
# earlier releases could leave held on a pooled server connection.
MIGRATION_LOCK_ID = 87231402
MIGRATION_LOCK_TIMEOUT = "60s"
MIGRATION_CONNECT_TIMEOUT_SECONDS = 15
HOSTED_DATABASE_VARS = ("DATABASE_URL", "POSTGRES_URL", "POSTGRES_PRISMA_URL", "POSTGRES_URL_NON_POOLING")


class MigrationConfigError(RuntimeError):
    pass


def is_pooled_url(url: str) -> bool:
    parsed = make_url(url)
    host = (parsed.host or "").lower()
    if "-pooler." in host or ".pooler." in host:
        return True
    if parsed.port == 6543:
        return True
    return str(parsed.query.get("pgbouncer", "")).lower() in {"1", "true"}


def neon_direct_url(url: str) -> str | None:
    parsed = make_url(url)
    host = (parsed.host or "").lower()
    if not host.endswith(".neon.tech") or "-pooler." not in host:
        return None
    return parsed.set(host=host.replace("-pooler.", ".", 1)).render_as_string(hide_password=False)


def migration_database_url(settings: Settings | None = None) -> str:
    settings = settings or get_settings()
    url = settings.database_url_unpooled
    if not url:
        if os.getenv("VERCEL") and not any(os.getenv(name) for name in HOSTED_DATABASE_VARS):
            raise MigrationConfigError(
                "No database URL is set. Set DATABASE_URL and DATABASE_URL_UNPOOLED "
                "for this Vercel environment."
            )
        url = neon_direct_url(settings.database_url) or settings.database_url
    if is_pooled_url(url):
        raise MigrationConfigError(
            "Migrations need a direct (non-pooled) PostgreSQL connection. "
            "Set DATABASE_URL_UNPOOLED to a host without '-pooler'."
        )
    return url


def should_skip_preview() -> bool:
    if os.getenv("VERCEL_ENV") not in {"preview", "development"}:
        return False
    return os.getenv("MIGRATE_ON_PREVIEW", "").strip().lower() not in {"1", "true", "yes"}


def run_migrations() -> None:
    migration_database_url()
    root = Path(__file__).resolve().parents[2]
    config = Config(str(root / "alembic.ini"))
    config.set_main_option("script_location", str(root / "alembic"))
    command.upgrade(config, "head")


def register_telegram() -> None:
    """Register the Telegram webhook and commands during production deploys only."""
    vercel_prod = os.getenv("VERCEL_ENV") == "production"
    vps_prod = (
        os.getenv("APP_ENV") == "production"
        and os.getenv("REGISTER_TELEGRAM_ON_MIGRATE", "").strip().lower() in {"1", "true", "yes"}
    )
    if not (vercel_prod or vps_prod):
        return
    settings = get_settings()
    if not settings.telegram_configured:
        if settings.bot_token or settings.telegram_webhook_secret:
            print("Skipping Telegram setup: set both BOT_TOKEN and a valid TELEGRAM_WEBHOOK_SECRET.")
        return
    from app.services.telegram import TelegramError, register_webhook

    try:
        register_webhook()
    except TelegramError as exc:
        # The website must still deploy when Telegram is unavailable.
        print(f"Telegram setup failed: {exc}", file=sys.stderr)
        return
    print("Telegram webhook and commands registered.")


def main() -> int:
    if should_skip_preview():
        print(
            "Skipping database migrations for this non-production Vercel deployment. "
            "Set MIGRATE_ON_PREVIEW=true to run them."
        )
        return 0
    try:
        run_migrations()
    except MigrationConfigError as exc:
        print(f"Migration setup failed: {exc}", file=sys.stderr)
        return 1
    register_telegram()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
