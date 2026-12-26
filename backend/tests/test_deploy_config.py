import io

from app.core.config import Settings, normalize_database_url
from app.services.storage import FILE_UPLOADS_UNAVAILABLE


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


def test_file_uploads_enabled_by_default_locally(monkeypatch) -> None:
    monkeypatch.delenv("VERCEL", raising=False)
    settings = Settings(jwt_secret="test-secret-value", storage_backend="local")
    assert settings.file_uploads_enabled is True


def test_file_uploads_disabled_on_vercel_without_s3(monkeypatch) -> None:
    monkeypatch.setenv("VERCEL", "1")
    settings = Settings(jwt_secret="test-secret-value", storage_backend="local")
    assert settings.file_uploads_enabled is False


def test_file_uploads_enabled_on_vercel_with_s3(monkeypatch) -> None:
    monkeypatch.setenv("VERCEL", "1")
    settings = Settings(jwt_secret="test-secret-value", storage_backend="s3")
    assert settings.file_uploads_enabled is True


def test_vercel_document_upload_returns_503(client, auth_headers, monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    from app.core.config import get_settings

    get_settings.cache_clear()

    response = client.post(
        "/api/documents",
        headers=auth_headers,
        files={"file": ("note.txt", io.BytesIO(b"hello"), "text/plain")},
    )
    assert response.status_code == 503
    assert response.json()["detail"] == FILE_UPLOADS_UNAVAILABLE

    get_settings.cache_clear()


def test_vercel_text_thought_without_file_still_works(client, auth_headers, monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    from app.core.config import get_settings

    get_settings.cache_clear()

    libraries = client.get("/api/libraries", headers=auth_headers)
    inbox = next(item for item in libraries.json() if item["kind"] == "inbox")
    thought = client.post(
        "/api/thoughts",
        headers=auth_headers,
        json={
            "title": "Plain text",
            "content": "No attachment needed.",
            "content_type": "note",
            "library_id": inbox["id"],
        },
    )
    assert thought.status_code == 201, thought.text

    get_settings.cache_clear()