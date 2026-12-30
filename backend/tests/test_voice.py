import io
import logging
import uuid
import wave

import httpx
import pytest
from sqlalchemy.exc import SQLAlchemyError

from app.api import thoughts as thoughts_api
from app.core.config import Settings, get_settings
from app.models import Document, Library, Thought
from app.services import transcription


def wav_bytes(seconds: float = 0.1) -> bytes:
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(8000)
        out.writeframes(b"\x00\x00" * int(8000 * seconds))
    return buffer.getvalue()


@pytest.fixture
def provider(monkeypatch, tmp_path):
    settings = get_settings()
    monkeypatch.setattr(settings, "ai_api_key", "test-ai-key")
    monkeypatch.setattr(settings, "ai_base_url", "https://speech.example.test/v1")
    monkeypatch.setattr(settings, "ai_provider", "openai-compatible")
    monkeypatch.setattr(settings, "transcription_api_key", "")
    monkeypatch.setattr(settings, "transcription_base_url", "")
    monkeypatch.setattr(settings, "transcription_model", "gpt-transcribe")
    monkeypatch.setattr(settings, "embedding_provider", "local")
    monkeypatch.setattr(settings, "storage_backend", "local")
    monkeypatch.setattr(settings, "storage_dir", str(tmp_path))
    monkeypatch.delenv("VERCEL", raising=False)

    calls = []
    replies = []

    def fake_post(url, **kwargs):
        calls.append({"url": url, **kwargs, "data": dict(kwargs.get("data") or {})})
        reply = replies.pop(0) if replies else httpx.Response(200, json={"text": "Hello world", "language": "english", "duration": 1.5})
        if isinstance(reply, Exception):
            raise reply
        return reply

    monkeypatch.setattr(transcription.httpx, "post", fake_post)
    return {"calls": calls, "replies": replies, "settings": settings, "storage": tmp_path}


def send(client, headers, *, data=None, name="clip.wav", mime="audio/wav", **fields):
    form = {"consent": "true", **fields}
    return client.post(
        "/api/transcriptions",
        headers=headers,
        data=form,
        files={"file": (name, wav_bytes() if data is None else data, mime)},
    )


def other_user(client):
    response = client.post(
        "/api/auth/register",
        json={"email": f"other-{uuid.uuid4().hex[:8]}@example.com", "password": "password123", "full_name": "Other"},
    )
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_transcription_requires_auth(client, provider):
    assert send(client, {}).status_code == 401
    assert client.get("/api/transcriptions/config").status_code == 401
    assert client.post("/api/thoughts/voice", data={"content": "x"}).status_code == 401
    assert provider["calls"] == []


def test_transcription_uses_ai_settings_and_detects_language(client, auth_headers, provider):
    response = send(client, auth_headers)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["transcript"] == "Hello world"
    assert body["language"] == "en"
    assert body["audio_stored"] is False
    call = provider["calls"][0]
    assert call["url"] == "https://speech.example.test/v1/audio/transcriptions"
    assert call["headers"]["Authorization"] == "Bearer test-ai-key"
    assert call["data"] == {"model": "gpt-transcribe", "response_format": "json"}
    assert "test-ai-key" not in response.text
    assert list(provider["storage"].iterdir()) == []


@pytest.mark.parametrize("language", ["en", "ru", "uz"])
def test_transcription_forwards_selected_language(client, auth_headers, provider, language):
    provider["replies"].append(httpx.Response(200, json={"text": "Salom"}))
    response = send(client, auth_headers, language=language)
    assert response.status_code == 200
    assert "language" not in provider["calls"][0]["data"]
    assert provider["calls"][0]["data"]["languages[]"] == [language]
    assert response.json()["language"] == language


def test_whisper_still_sends_singular_language(client, auth_headers, provider, monkeypatch):
    monkeypatch.setattr(provider["settings"], "transcription_model", "whisper-1")
    provider["replies"].append(httpx.Response(200, json={"text": "Salom"}))
    response = send(client, auth_headers, language="uz")
    assert response.status_code == 200
    assert provider["calls"][0]["data"]["language"] == "uz"
    assert "languages[]" not in provider["calls"][0]["data"]
    assert provider["calls"][0]["data"]["response_format"] == "verbose_json"


@pytest.mark.parametrize("model", ["gpt-transcribe", "whisper-1"])
def test_rejected_language_hint_retries_without_it(client, auth_headers, provider, monkeypatch, model):
    monkeypatch.setattr(provider["settings"], "transcription_model", model)
    provider["replies"].extend([
        httpx.Response(400, json={"error": {"code": "unsupported_language"}}),
        httpx.Response(200, json={"text": "Salom", "languages": []}),
    ])
    response = send(client, auth_headers, language="uz")
    assert response.status_code == 200
    assert response.json()["language"] == "uz"
    assert len(provider["calls"]) == 2
    assert not {"language", "languages[]"} & set(provider["calls"][1]["data"])


def test_gpt_transcribe_reads_languages_array(client, auth_headers, provider):
    provider["replies"].append(httpx.Response(200, json={"text": "Salom", "languages": [{"code": "uz"}]}))
    response = send(client, auth_headers)
    assert response.status_code == 200
    assert response.json()["language"] == "uz"


def test_dedicated_transcription_settings_win(client, auth_headers, provider, monkeypatch):
    monkeypatch.setattr(provider["settings"], "transcription_api_key", "speech-key")
    monkeypatch.setattr(provider["settings"], "transcription_base_url", "https://other.example.test/v1/")
    monkeypatch.setattr(provider["settings"], "transcription_model", "gpt-4o-transcribe")
    send(client, auth_headers)
    call = provider["calls"][0]
    assert call["url"] == "https://other.example.test/v1/audio/transcriptions"
    assert call["headers"]["Authorization"] == "Bearer speech-key"
    assert call["data"]["response_format"] == "json"


def test_verbose_format_falls_back_to_json(client, auth_headers, provider, monkeypatch):
    monkeypatch.setattr(provider["settings"], "transcription_model", "whisper-1")
    provider["replies"].extend([httpx.Response(400, json={}), httpx.Response(200, json={"text": "ok"})])
    response = send(client, auth_headers)
    assert response.status_code == 200
    assert response.json()["language"] is None
    assert provider["calls"][1]["data"]["response_format"] == "json"


def test_consent_is_required(client, auth_headers, provider):
    response = send(client, auth_headers, consent="false")
    assert response.status_code == 400
    assert response.json()["code"] == "consent_required"
    assert provider["calls"] == []


def test_not_configured(client, auth_headers, provider, monkeypatch):
    monkeypatch.setattr(provider["settings"], "ai_api_key", "")
    response = send(client, auth_headers)
    assert response.status_code == 503
    assert response.json()["code"] == "not_configured"
    assert client.get("/api/transcriptions/config", headers=auth_headers).json()["configured"] is False


@pytest.mark.parametrize(
    ("data", "name", "mime"),
    [
        (b"ID3" + b"\x00" * 32, "a.mp3", "audio/mpeg"),
        (b"\x00\x00\x00\x20ftypM4A " + b"\x00" * 32, "a.m4a", "audio/x-m4a"),
        (b"\x1a\x45\xdf\xa3" + b"\x00" * 32, "a.webm", "audio/webm;codecs=opus"),
        (b"OggS" + b"\x00" * 32, "a.ogg", "application/octet-stream"),
    ],
)
def test_supported_formats(client, auth_headers, provider, data, name, mime):
    assert send(client, auth_headers, data=data, name=name, mime=mime).status_code == 200


@pytest.mark.parametrize(
    ("data", "name", "mime", "status", "code"),
    [
        (b"%PDF-1.4", "a.pdf", "application/pdf", 415, "unsupported_format"),
        (b"not really audio", "a.mp3", "audio/mpeg", 415, "unsupported_format"),
        (b"", "a.wav", "audio/wav", 400, "empty_audio"),
    ],
)
def test_invalid_audio(client, auth_headers, provider, data, name, mime, status, code):
    response = send(client, auth_headers, data=data, name=name, mime=mime)
    assert response.status_code == status
    assert response.json()["code"] == code
    assert provider["calls"] == []


def test_size_limit(client, auth_headers, provider, monkeypatch):
    monkeypatch.setattr(provider["settings"], "transcription_max_bytes", 100)
    response = send(client, auth_headers)
    assert response.status_code == 413
    assert response.json()["code"] == "file_too_large"


def test_vercel_caps_size(monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    settings = Settings(_env_file=None, jwt_secret="test-secret-value")
    assert settings.transcription_limit_bytes == 4 * 1024 * 1024


@pytest.mark.parametrize(
    ("reply", "status", "code"),
    [
        (httpx.Response(500, text="secret provider detail"), 502, "provider_error"),
        (httpx.Response(429, headers={"retry-after": "12"}), 429, "rate_limited"),
        (httpx.Response(401), 503, "not_configured"),
        (httpx.Response(200, json={"text": "  "}), 422, "empty_result"),
        (httpx.Response(200, text="<html>"), 502, "provider_error"),
        (httpx.ReadTimeout("slow"), 504, "provider_timeout"),
        (httpx.ConnectError("down"), 502, "provider_unavailable"),
    ],
)
def test_provider_errors(client, auth_headers, provider, caplog, reply, status, code):
    provider["replies"].append(reply)
    with caplog.at_level(logging.DEBUG):
        response = send(client, auth_headers)
    assert response.status_code == status
    assert response.json()["code"] == code
    assert "secret provider detail" not in response.text
    assert "test-ai-key" not in caplog.text


def test_transcript_is_not_logged(client, auth_headers, provider, caplog):
    provider["replies"].append(httpx.Response(200, json={"text": "private words"}))
    with caplog.at_level(logging.DEBUG):
        assert send(client, auth_headers).status_code == 200
    assert "private words" not in caplog.text


def test_user_rate_limit(client, auth_headers, provider, monkeypatch):
    monkeypatch.setattr(provider["settings"], "transcription_rate_limit", 2)
    assert send(client, auth_headers).status_code == 200
    assert send(client, auth_headers).status_code == 200
    limited = send(client, auth_headers)
    assert limited.status_code == 429
    assert limited.json()["code"] == "rate_limited"
    assert int(limited.headers["retry-after"]) > 0
    assert send(client, other_user(client)).status_code == 200


def test_transcription_works_without_storage(client, auth_headers, provider, monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    config = client.get("/api/transcriptions/config", headers=auth_headers).json()
    assert config["audio_storage_enabled"] is False
    assert send(client, auth_headers).status_code == 200
    refused = client.post(
        "/api/thoughts/voice",
        headers=auth_headers,
        data={"content": "text"},
        files={"file": ("clip.wav", wav_bytes(), "audio/wav")},
    )
    assert refused.status_code == 409
    assert refused.json()["code"] == "storage_unavailable"
    saved = client.post(
        "/api/thoughts/voice",
        headers=auth_headers,
        data={"content": "text", "source_filename": "clip.wav", "detected_language": "uz"},
    )
    assert saved.status_code == 201
    assert saved.json()["document_id"] is None
    assert saved.json()["source_filename"] == "clip.wav"


def test_save_voice_note_with_audio(client, auth_headers, provider):
    libraries = client.get("/api/libraries", headers=auth_headers).json()
    inbox = next(item for item in libraries if item["kind"] == "inbox")
    response = client.post(
        "/api/thoughts/voice",
        headers=auth_headers,
        data={"title": "Lecture", "content": "Edited transcript", "detected_language": "russian"},
        files={"file": ("лекция.wav", wav_bytes(), "audio/wav")},
    )
    assert response.status_code == 201, response.text
    note = response.json()
    assert note["library_id"] == inbox["id"]
    assert note["content_type"] == "voice"
    assert note["detected_language"] == "ru"
    assert note["source_filename"] == "лекция.wav"
    assert note["created_at"]
    audio = client.get(f"/api/documents/{note['document_id']}/file", headers=auth_headers)
    assert audio.status_code == 200
    assert audio.content == wav_bytes()

    listed = client.get("/api/thoughts", headers=auth_headers).json()["items"]
    assert listed[0]["detected_language"] == "ru"

    assert client.delete(f"/api/thoughts/{note['id']}", headers=auth_headers).status_code == 204
    assert client.get(f"/api/documents/{note['document_id']}", headers=auth_headers).status_code == 404
    assert not [path for path in provider["storage"].rglob("*") if path.is_file()]


def test_save_to_existing_and_new_library(client, auth_headers, provider):
    library = client.post("/api/libraries", headers=auth_headers, json={"name": "Work"}).json()
    existing = client.post(
        "/api/thoughts/voice", headers=auth_headers, data={"content": "one", "library_id": library["id"]}
    )
    assert existing.json()["library_id"] == library["id"]

    created = client.post(
        "/api/thoughts/voice", headers=auth_headers, data={"content": "two", "new_library_name": "Ideas"}
    )
    libraries = {item["id"]: item["name"] for item in client.get("/api/libraries", headers=auth_headers).json()}
    assert libraries[created.json()["library_id"]] == "Ideas"


def test_voice_notes_are_isolated_between_users(client, auth_headers, provider):
    library = client.post("/api/libraries", headers=auth_headers, json={"name": "Mine"}).json()
    note = client.post(
        "/api/thoughts/voice",
        headers=auth_headers,
        data={"content": "private", "library_id": library["id"]},
        files={"file": ("clip.wav", wav_bytes(), "audio/wav")},
    ).json()
    intruder = other_user(client)
    assert client.get("/api/thoughts", headers=intruder).json()["items"] == []
    assert client.get(f"/api/thoughts/{note['id']}", headers=intruder).status_code == 404
    assert client.get(f"/api/documents/{note['document_id']}/file", headers=intruder).status_code == 404
    assert client.delete(f"/api/thoughts/{note['id']}", headers=intruder).status_code == 404
    attempt = client.post(
        "/api/thoughts/voice", headers=intruder, data={"content": "x", "library_id": library["id"]}
    )
    assert attempt.status_code == 404


def test_failed_save_rolls_back_and_removes_audio(client, auth_headers, provider, monkeypatch, db):
    def boom(_thought):
        raise SQLAlchemyError("db down")

    monkeypatch.setattr(thoughts_api, "_store_embedding", boom)
    response = client.post(
        "/api/thoughts/voice",
        headers=auth_headers,
        data={"content": "will fail", "new_library_name": "Ghost"},
        files={"file": ("clip.wav", wav_bytes(), "audio/wav")},
    )
    assert response.status_code == 503
    assert response.json()["code"] == "save_failed"
    assert db.query(Library).filter(Library.name == "Ghost").count() == 0
    assert db.query(Thought).filter(Thought.content == "will fail").count() == 0
    assert db.query(Document).filter(Document.title == "will fail").count() == 0
    assert not [path for path in provider["storage"].rglob("*") if path.is_file()]


def test_storage_failure_is_reported(client, auth_headers, provider, monkeypatch):
    def boom(*_args):
        raise OSError("disk")

    monkeypatch.setattr(thoughts_api, "store_bytes", boom)
    response = client.post(
        "/api/thoughts/voice",
        headers=auth_headers,
        data={"content": "x"},
        files={"file": ("clip.wav", wav_bytes(), "audio/wav")},
    )
    assert response.status_code == 503
    assert response.json()["code"] == "storage_failed"


def test_blank_voice_note_is_rejected(client, auth_headers, provider):
    response = client.post("/api/thoughts/voice", headers=auth_headers, data={"content": "   "})
    assert response.status_code == 422
    assert response.json()["code"] == "empty_note"
