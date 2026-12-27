import json

import httpx
import pytest
from fastapi import HTTPException

from app.core.config import Settings, get_settings
from app.services import ai, transcription


def make(**values) -> Settings:
    return Settings(_env_file=None, jwt_secret="test-secret-value", **values)


def test_openai_defaults_are_unchanged():
    settings = make(ai_api_key="sk-proj-example")
    assert settings.ai_base_url == "https://api.openai.com/v1"
    assert settings.ai_model == "gpt-4o-mini"
    assert settings.transcription_url == "https://api.openai.com/v1"
    assert settings.transcription_model == "whisper-1"


def test_groq_key_selects_groq_defaults():
    settings = make(ai_api_key=' "gsk_example" ')
    assert settings.ai_api_key == "gsk_example"
    assert settings.ai_base_url == "https://api.groq.com/openai/v1"
    assert settings.ai_model == "llama-3.3-70b-versatile"
    assert settings.transcription_url == "https://api.groq.com/openai/v1"
    assert settings.transcription_model == "whisper-large-v3-turbo"


def test_explicit_settings_win():
    settings = make(ai_api_key="gsk_example", ai_base_url="https://proxy.example.test/v1/chat/completions", ai_model="m")
    assert settings.ai_base_url == "https://proxy.example.test/v1"
    assert settings.ai_model == "m"


def test_custom_model_is_kept_for_known_provider():
    settings = make(ai_api_key="AIzaExample", ai_model="gemini-custom")
    assert settings.ai_base_url.endswith("/v1beta/openai")
    assert settings.ai_model == "gemini-custom"


def test_separate_openai_transcription_key():
    settings = make(ai_api_key="gsk_example", transcription_api_key="sk-proj-example")
    assert settings.transcription_url == "https://api.openai.com/v1"
    assert settings.transcription_model == "whisper-1"


@pytest.fixture
def configured(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "ai_api_key", "test-key")
    monkeypatch.setattr(settings, "ai_provider", "openai-compatible")
    monkeypatch.setattr(settings, "ai_base_url", "https://ai.example.test/v1")
    monkeypatch.setattr(settings, "ai_model", "retired-model")
    monkeypatch.setattr(ai, "_resolved_models", {})
    return settings


def test_ai_error_reports_status_without_provider_message(configured, monkeypatch):
    body = {"error": {"code": "invalid_api_key", "message": "Incorrect API key provided: sk-secret"}}
    monkeypatch.setattr(ai.httpx, "post", lambda *a, **k: httpx.Response(401, json=body))
    with pytest.raises(HTTPException) as caught:
        ai.complete([{"role": "user", "content": "hi"}])
    assert caught.value.status_code == 502
    assert caught.value.detail == "The AI provider rejected the request (401 invalid_api_key)"


def test_ai_falls_back_when_model_is_missing(configured, monkeypatch):
    used = []

    def post(url, json, **kwargs):
        used.append(json["model"])
        if json["model"] == "retired-model":
            return httpx.Response(404, json={"error": {"code": "model_not_found", "message": "model not found"}})
        return httpx.Response(200, json={"choices": [{"message": {"content": "ok"}}]})

    models = {"data": [{"id": "whisper-large-v3"}, {"id": "openai/gpt-oss-120b"}]}
    monkeypatch.setattr(ai.httpx, "post", post)
    monkeypatch.setattr(ai.httpx, "get", lambda *a, **k: httpx.Response(200, json=models))
    assert ai.complete([{"role": "user", "content": "hi"}]) == "ok"
    assert used == ["retired-model", "openai/gpt-oss-120b"]


def test_gemini_transcription(configured, monkeypatch):
    monkeypatch.setattr(configured, "transcription_api_key", "AIzaExample")
    monkeypatch.setattr(configured, "transcription_base_url", "https://generativelanguage.googleapis.com/v1beta/openai")
    monkeypatch.setattr(configured, "transcription_model", "gemini-2.5-flash")
    calls = []

    def post(url, **kwargs):
        calls.append(url)
        text = json.dumps({"text": "Salom", "language": "uz"})
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": text}]}}]})

    monkeypatch.setattr(transcription.httpx, "post", post)
    result = transcription.transcribe(transcription.AudioUpload("a.wav", "audio/wav", b"RIFF"))
    assert calls == ["https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent"]
    assert (result.text, result.language) == ("Salom", "uz")
