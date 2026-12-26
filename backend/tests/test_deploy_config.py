from app.core.config import normalize_database_url


def test_normalize_hosted_postgres_urls() -> None:
    assert (
        normalize_database_url("postgres://user:pass@host:5432/leo")
        == "postgresql+psycopg://user:pass@host:5432/leo"
    )
    assert (
        normalize_database_url("postgresql://user:pass@host/leo?sslmode=require")
        == "postgresql+psycopg://user:pass@host/leo?sslmode=require"
    )
    assert (
        normalize_database_url("postgresql+psycopg2://user:pass@host/leo")
        == "postgresql+psycopg://user:pass@host/leo"
    )
    assert (
        normalize_database_url("postgresql+psycopg://leo:leo@localhost:5432/leo")
        == "postgresql+psycopg://leo:leo@localhost:5432/leo"
    )
