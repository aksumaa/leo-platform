from app.core.config import Settings, normalize_database_url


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


def test_expose_reset_token_in_response_defaults_off(monkeypatch) -> None:
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.setenv("EXPOSE_RESET_TOKEN_LOCALLY", "false")
    settings = Settings(jwt_secret="test-secret-value")
    assert settings.expose_reset_token_in_response is False


def test_expose_reset_token_in_response_local_opt_in(monkeypatch) -> None:
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.setenv("EXPOSE_RESET_TOKEN_LOCALLY", "true")
    settings = Settings(jwt_secret="test-secret-value")
    assert settings.expose_reset_token_in_response is True


def test_expose_reset_token_in_response_ignored_on_vercel(monkeypatch) -> None:
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("EXPOSE_RESET_TOKEN_LOCALLY", "true")
    settings = Settings(jwt_secret="test-secret-value")
    assert settings.expose_reset_token_in_response is False
