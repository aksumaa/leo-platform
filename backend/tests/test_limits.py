from app.services.usage import PLAN_LIMITS
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from fastapi import HTTPException

from app.api import assistant as assistant_api
from app.core.config import get_settings
from app.models import TranscriptionUsage, User
from app.services.usage import ASSISTANT, TRANSCRIPTION, DailyLimitReached, reserve_usage
from app.api import voice as voice_api
from app.services.transcription import Transcript


@pytest.fixture
def ai(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "ai_api_key", "test-ai-key")
    monkeypatch.setattr(settings, "embedding_provider", "local")
    monkeypatch.setitem(PLAN_LIMITS["pro"], "assistant", 2)
    calls = []

    def fake_complete(messages, **kwargs):
        calls.append(messages)
        return "answer"

    monkeypatch.setattr(assistant_api, "complete", fake_complete)
    return {"settings": settings, "calls": calls}


def ask(client, headers):
    return client.post("/api/assistant/ask", headers=headers, json={"message": "hello"})


def other(client):
    response = client.post(
        "/api/auth/register",
        json={"email": f"limit-{uuid.uuid4().hex[:8]}@example.com", "password": "password123", "full_name": "Other"},
    )
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_assistant_daily_limit(client, auth_headers, ai):
    assert ask(client, auth_headers).status_code == 200
    assert ask(client, auth_headers).status_code == 200
    blocked = ask(client, auth_headers)
    assert blocked.status_code == 429
    assert blocked.json()["code"] == "daily_limit"
    assert "daily limit of 2 AI assistant requests" in blocked.json()["detail"]
    assert 0 < int(blocked.headers["retry-after"]) <= 86401
    assert len(ai["calls"]) == 2
    assert len(client.get("/api/conversations", headers=auth_headers).json()) == 2
    assert ask(client, other(client)).status_code == 200


def test_failed_assistant_call_does_not_use_quota(client, auth_headers, ai, monkeypatch):
    def fail(messages, **kwargs):
        raise HTTPException(status_code=502, detail="down")

    monkeypatch.setattr(assistant_api, "complete", fail)
    for _ in range(3):
        assert ask(client, auth_headers).status_code == 502
    monkeypatch.setattr(assistant_api, "complete", lambda messages, **kwargs: "ok")
    assert ask(client, auth_headers).status_code == 200


def test_transcription_daily_limit(client, auth_headers, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "transcription_api_key", "test-key")
    monkeypatch.setattr(settings, "transcription_base_url", "https://speech.example.test/v1")
    monkeypatch.setitem(PLAN_LIMITS["pro"], "transcription", 1)
    calls = []

    def fake_transcribe(audio, language=None):
        calls.append(audio)
        return Transcript("hello", "en", 1.0)

    monkeypatch.setattr(voice_api, "transcribe", fake_transcribe)

    def send(headers):
        return client.post(
            "/api/transcriptions",
            headers=headers,
            data={"consent": "true"},
            files={"file": ("clip.ogg", b"OggS" + b"\x00" * 32, "audio/ogg")},
        )

    assert send(auth_headers).status_code == 200
    blocked = send(auth_headers)
    assert blocked.status_code == 429
    assert blocked.json()["code"] == "daily_limit"
    assert "daily limit of 1 transcriptions" in blocked.json()["detail"]
    assert len(calls) == 1
    assert send(other(client)).status_code == 200


def test_daily_count_survives_rate_window_and_resets_next_day(db, monkeypatch):
    settings = get_settings()
    monkeypatch.setitem(PLAN_LIMITS["pro"], "transcription", 2)
    monkeypatch.setattr(settings, "transcription_rate_limit", 5)
    monkeypatch.setattr(settings, "transcription_rate_window_seconds", 1)
    monkeypatch.setitem(PLAN_LIMITS["pro"], "assistant", 1)
    user = User(email=f"day-{uuid.uuid4().hex[:8]}@example.com", full_name="Day")
    db.add(user)
    db.commit()
    now = datetime.now(UTC)
    today = now.replace(hour=0, minute=0, second=0, microsecond=0)
    db.add_all(
        [
            TranscriptionUsage(user_id=user.id, feature=TRANSCRIPTION, created_at=today - timedelta(hours=1)),
            TranscriptionUsage(user_id=user.id, feature=TRANSCRIPTION, created_at=today),
        ]
    )
    db.commit()
    reserve_usage(db, user.id, TRANSCRIPTION)
    with pytest.raises(DailyLimitReached):
        reserve_usage(db, user.id, TRANSCRIPTION)
    # Features are counted separately.
    reserve_usage(db, user.id, ASSISTANT)
    with pytest.raises(DailyLimitReached):
        reserve_usage(db, user.id, ASSISTANT)
