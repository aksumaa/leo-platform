from logging.config import fileConfig

from alembic import context
from sqlalchemy import create_engine, pool, text

from app.core.migrate import (
    MIGRATION_CONNECT_TIMEOUT_SECONDS,
    MIGRATION_LOCK_ID,
    MIGRATION_LOCK_TIMEOUT,
    migration_database_url,
)
from app.models import Base

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

database_url = migration_database_url()
target_metadata = Base.metadata


def run_migrations_offline() -> None:
    context.configure(url=database_url, target_metadata=target_metadata, literal_binds=True, dialect_opts={"paramstyle": "named"})
    with context.begin_transaction():
        context.run_migrations()


def _ensure_extensions(connection) -> None:
    for extension in ("vector", "pgcrypto"):
        try:
            with connection.begin_nested():
                connection.execute(text(f"CREATE EXTENSION IF NOT EXISTS {extension}"))
        except Exception:
            # Hosted databases often require an admin to enable extensions first.
            pass


def run_migrations_online() -> None:
    connectable = create_engine(
        database_url,
        poolclass=pool.NullPool,
        connect_args={"connect_timeout": MIGRATION_CONNECT_TIMEOUT_SECONDS},
    )
    try:
        # One transaction holds the lock and applies every revision, so the
        # lock is released on commit, rollback, or disconnect.
        with connectable.begin() as connection:
            connection.execute(text(f"SET LOCAL lock_timeout = '{MIGRATION_LOCK_TIMEOUT}'"))
            connection.execute(text("SELECT pg_advisory_xact_lock(:lock_id)"), {"lock_id": MIGRATION_LOCK_ID})
            _ensure_extensions(connection)
            context.configure(connection=connection, target_metadata=target_metadata)
            with context.begin_transaction():
                context.run_migrations()
    finally:
        connectable.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
