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


def migration_database_url(settings: Settings | None = None) -> str:
    settings = settings or get_settings()
    url = settings.database_url_unpooled
    if not url:
        if os.getenv("VERCEL"):
            raise MigrationConfigError(
                "DATABASE_URL_UNPOOLED is not set. Set it to the direct (non-pooled) "
                "PostgreSQL connection string for this Vercel environment."
            )
        url = settings.database_url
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
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
