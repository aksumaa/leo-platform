import json
import os
import subprocess
import sys
import uuid
from pathlib import Path

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

from app.core import migrate
from app.core.config import Settings, get_settings

BACKEND = Path(__file__).resolve().parents[1]
POOLED = "postgresql://user:pass@ep-example-pooler.us-east-2.aws.neon.tech/leo?sslmode=require"
DIRECT = "postgresql://user:pass@ep-example.us-east-2.aws.neon.tech/leo?sslmode=require"


@pytest.fixture(autouse=True)
def clean_env(monkeypatch):
    for name in ("VERCEL", "VERCEL_ENV", "MIGRATE_ON_PREVIEW", "DATABASE_URL_UNPOOLED", "POSTGRES_URL_NON_POOLING"):
        monkeypatch.delenv(name, raising=False)


def _settings(**values) -> Settings:
    return Settings(_env_file=None, jwt_secret="test-secret-value", **values)


def test_migrations_prefer_unpooled_url(monkeypatch) -> None:
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("DATABASE_URL", POOLED)
    monkeypatch.setenv("DATABASE_URL_UNPOOLED", DIRECT)
    settings = _settings()
    assert migrate.migration_database_url(settings) == DIRECT.replace("postgresql://", "postgresql+psycopg://")
    assert "-pooler." in settings.database_url


def test_migrations_accept_non_pooling_alias(monkeypatch) -> None:
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("POSTGRES_URL_NON_POOLING", DIRECT)
    assert migrate.migration_database_url(_settings()).startswith("postgresql+psycopg://user:pass@ep-example.")


def test_neon_pooled_url_derives_direct_url(monkeypatch) -> None:
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("DATABASE_URL", POOLED)
    assert migrate.migration_database_url(_settings()) == DIRECT.replace("postgresql://", "postgresql+psycopg://")


def test_vercel_requires_a_database_url(monkeypatch) -> None:
    monkeypatch.setenv("VERCEL", "1")
    for name in migrate.HOSTED_DATABASE_VARS:
        monkeypatch.delenv(name, raising=False)
    with pytest.raises(migrate.MigrationConfigError, match="DATABASE_URL_UNPOOLED"):
        migrate.migration_database_url(_settings())


def test_unknown_pooled_url_requires_unpooled_url() -> None:
    with pytest.raises(migrate.MigrationConfigError, match="DATABASE_URL_UNPOOLED"):
        migrate.migration_database_url(_settings(database_url="postgresql://user:pass@db.pooler.example.com:6543/leo"))


def test_pooled_migration_url_is_rejected() -> None:
    with pytest.raises(migrate.MigrationConfigError, match="direct"):
        migrate.migration_database_url(_settings(database_url_unpooled=POOLED))


def test_local_migrations_fall_back_to_database_url() -> None:
    settings = _settings(database_url="postgresql://leo:leo@localhost:5432/leo")
    assert migrate.migration_database_url(settings) == settings.database_url


def test_preview_skips_migrations_unless_enabled(monkeypatch) -> None:
    calls = []
    monkeypatch.setattr(migrate, "run_migrations", lambda: calls.append(True))
    monkeypatch.setenv("VERCEL_ENV", "preview")
    assert migrate.main() == 0
    assert calls == []
    monkeypatch.setenv("MIGRATE_ON_PREVIEW", "true")
    assert migrate.main() == 0
    assert calls == [True]


def test_production_runs_migrations(monkeypatch) -> None:
    calls = []
    monkeypatch.setattr(migrate, "run_migrations", lambda: calls.append(True))
    monkeypatch.setenv("VERCEL_ENV", "production")
    assert migrate.main() == 0
    assert calls == [True]


def test_missing_unpooled_url_fails_deploy(monkeypatch) -> None:
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("VERCEL_ENV", "production")
    monkeypatch.setattr(migrate, "get_settings", lambda: _settings(database_url_unpooled=POOLED))
    assert migrate.main() == 1


def test_api_startup_does_not_migrate(monkeypatch) -> None:
    from app import main

    def fail() -> None:
        raise AssertionError("API startup must not run migrations")

    monkeypatch.setattr(migrate, "run_migrations", fail)
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("RUN_MIGRATIONS", "true")
    main.on_startup()


def test_vercel_build_runs_migrations() -> None:
    config = json.loads((BACKEND.parent / "vercel.json").read_text())
    assert config["services"]["backend"]["buildCommand"] == "python -m app.core.migrate"


def test_deploy_migrations_apply_on_direct_connection() -> None:
    base = make_url(get_settings().test_database_url)
    schema = f"migrate_{uuid.uuid4().hex[:8]}"
    engine = create_engine(base)
    with engine.begin() as connection:
        connection.execute(text(f"CREATE SCHEMA {schema}"))
    try:
        direct = base.update_query_dict({"options": f"-csearch_path={schema},public"})
        env = {
            **os.environ,
            "VERCEL": "1",
            "VERCEL_ENV": "production",
            "JWT_SECRET": "test-secret-value",
            # An unreachable runtime URL proves migrations use the direct one.
            "DATABASE_URL": "postgresql://nobody:nobody@127.0.0.1:1/unused",
            "DATABASE_URL_UNPOOLED": direct.render_as_string(hide_password=False),
        }
        result = subprocess.run(
            [sys.executable, "-m", "app.core.migrate"],
            cwd=BACKEND,
            env=env,
            capture_output=True,
            text=True,
            timeout=120,
        )
        assert result.returncode == 0, result.stderr
        with engine.connect() as connection:
            version = connection.execute(text(f"SELECT version_num FROM {schema}.alembic_version")).scalar_one()
            locks = connection.execute(
                text("SELECT count(*) FROM pg_locks WHERE locktype = 'advisory' AND objid = :id"),
                {"id": migrate.MIGRATION_LOCK_ID},
            ).scalar_one()
        assert version
        assert locks == 0
    finally:
        with engine.begin() as connection:
            connection.execute(text(f"DROP SCHEMA {schema} CASCADE"))
        engine.dispose()
