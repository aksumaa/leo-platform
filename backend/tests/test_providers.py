import json

import httpx
import pytest
from fastapi import HTTPException

from app.core.config import Settings, get_settings
from app.services import ai, transcription


def make(**values) -> Settings:
    return Settings(_env_file=None, jwt_secret="test-secret-value", **values)


def test_openai_defaults():
    settings = make(ai_api_key="sk-proj-example")
    assert settings.ai_base_url == "https://api.openai.com/v1"
    assert settings.ai_model == "gpt-6-luna"
    assert settings.transcription_url == "https://api.openai.com/v1"
    assert settings.transcription_model == "gpt-transcribe"


def test_groq_key_selects_groq_defaults():
    settings = make(ai_api_key=' "gsk_example" ')
    assert settings.ai_api_key == "gsk_example"
    assert settings.ai_base_url == "https://api.groq.com/openai/v1"
    assert settings.ai_model == "openai/gpt-oss-120b"
    assert settings.transcription_url == "https://api.groq.com/openai/v1"
    assert settings.transcription_model == "whisper-large-v3-turbo"


def test_legacy_defaults_still_map_for_other_providers():
    settings = make(ai_api_key="gsk_example", ai_model="gpt-4o-mini", transcription_model="whisper-1")
    assert settings.ai_model == "openai/gpt-oss-120b"
    assert settings.transcription_model == "whisper-large-v3-turbo"
    openai = make(ai_api_key="sk-proj-example", ai_model="gpt-4.1", transcription_model="whisper-1")
    assert (openai.ai_model, openai.transcription_model) == ("gpt-4.1", "whisper-1")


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
    assert settings.transcription_model == "gpt-transcribe"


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
    assert caught.value.detail == "The AI provider rejected the request (401 invalid_api_key; provider custom, key format unrecognized)"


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


def test_luna_chat_request_is_compatible(configured, monkeypatch):
    bodies = []

    def post(url, json, **kwargs):
        bodies.append(json)
        return httpx.Response(200, json={"choices": [{"message": {"content": "Salom"}}]})

    monkeypatch.setattr(ai.httpx, "post", post)
    monkeypatch.setattr(configured, "ai_base_url", "https://api.openai.com/v1")
    monkeypatch.setattr(configured, "ai_model", "gpt-6-luna")
    assert ai.complete([{"role": "user", "content": "Salom"}]) == "Salom"
    assert bodies[0]["reasoning_effort"] == "none" and bodies[0]["temperature"] == 0.2

    monkeypatch.setattr(configured, "ai_base_url", "https://openrouter.ai/api/v1")
    monkeypatch.setattr(configured, "ai_model", "openai/gpt-6-luna")
    ai.complete([{"role": "user", "content": "Salom"}])
    assert "temperature" not in bodies[1] and "reasoning_effort" not in bodies[1]


def test_vercel_gpt_transcribe_sends_languages(configured, monkeypatch):
    monkeypatch.setattr(configured, "transcription_api_key", "vck_example")
    monkeypatch.setattr(configured, "transcription_base_url", "https://ai-gateway.vercel.sh/v1")
    monkeypatch.setattr(configured, "transcription_model", "openai/gpt-transcribe")
    seen = {}

    def post(url, json, **kwargs):
        seen.update(json)
        return httpx.Response(200, json={"text": "Salom"})

    monkeypatch.setattr(transcription.httpx, "post", post)
    transcription.transcribe(transcription.AudioUpload("a.wav", "audio/wav", b"RIFF"), "uz")
    assert seen["providerOptions"] == {"openai": {"languages": ["uz"]}}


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


def test_new_gemini_key_format_uses_native_api(configured, monkeypatch):
    settings = make(ai_api_key="Bearer AQ.Example")
    assert settings.ai_api_key == "AQ.Example"
    assert settings.ai_model == "gemini-helium"
    assert settings.transcription_model == "gemini-transcribe-1"

    monkeypatch.setattr(configured, "ai_api_key", settings.ai_api_key)
    monkeypatch.setattr(configured, "ai_base_url", settings.ai_base_url)
    monkeypatch.setattr(configured, "ai_model", settings.ai_model)
    monkeypatch.setattr(configured, "transcription_api_key", "")
    monkeypatch.setattr(configured, "transcription_base_url", settings.transcription_base_url)
    monkeypatch.setattr(configured, "transcription_model", settings.transcription_model)
    calls = []

    def post(url, headers, json, **kwargs):
        calls.append((url, headers, json))
        if "transcribe" in url:
            parts = [{"audioTranscription": {"text": "Hello", "languageCode": "en"}}, {"audioTranscription": {"text": "there"}}]
        else:
            parts = [{"text": "thinking", "thought": True}, {"text": "Forty trees"}]
        return httpx.Response(200, json={"candidates": [{"content": {"parts": parts}}]})

    monkeypatch.setattr(ai.httpx, "post", post)
    assert ai.complete([{"role": "user", "content": "hi"}]) == "Forty trees"
    result = transcription.transcribe(transcription.AudioUpload("a.webm", "audio/webm", b"x"), "uz")
    assert (result.text, result.language) == ("Hello there", "en")
    assert calls[0][0] == "https://generativelanguage.googleapis.com/v1beta/models/gemini-helium:generateContent"
    assert calls[0][1] == {"x-goog-api-key": "AQ.Example"}
    assert calls[1][2]["generationConfig"]["audioTranscriptionConfig"]["languageCodes"] == ["uz-UZ"]


def test_model_name_selects_provider():
    assert make(ai_api_key="sk-" + "a" * 32, ai_model="deepseek-chat").ai_base_url == "https://api.deepseek.com/v1"
    assert make(ai_api_key="vck_example").ai_model == "openai/gpt-6-luna"
    assert make(ai_api_key="vck_example").transcription_model == "openai/gpt-transcribe"


def test_embedding_defaults_match_provider():
    assert make(ai_api_key="sk-or-example").embedding_model == "openai/text-embedding-3-small"
    assert make(ai_api_key="AQ.Example").embedding_model == "gemini-embedding-2"
    assert make(ai_api_key="sk-proj-example").embedding_model == "text-embedding-3-small"


def test_gemini_embeddings_use_database_size(configured, monkeypatch):
    from app.services import embeddings

    monkeypatch.setattr(configured, "ai_base_url", "https://generativelanguage.googleapis.com/v1beta/openai")
    monkeypatch.setattr(configured, "embedding_model", "gemini-embedding-2")
    monkeypatch.setattr(configured, "embedding_provider", "auto")
    seen = {}

    def post(url, json, **kwargs):
        seen.update(url=url, body=json)
        return httpx.Response(200, json={"embedding": {"values": [0.1] * 1536}}, request=httpx.Request("POST", url))

    monkeypatch.setattr(embeddings.httpx, "post", post)
    vector, kind = embeddings.embed_text("hello")
    assert kind == "provider" and len(vector) == 1536
    assert seen["url"].endswith("/models/gemini-embedding-2:embedContent")
    assert seen["body"]["outputDimensionality"] == 1536


def test_model_report_hides_keys(client, auth_headers, configured, monkeypatch):
    monkeypatch.setattr(configured, "ai_model", "test-key")
    assert client.get("/api/assistant/models").status_code == 401
    body = client.get("/api/assistant/models", headers=auth_headers).json()
    assert body["provider"] == "custom"
    assert body["model"] == "invalid"
    assert body["embedding_dimensions"] == 1536
    assert "test-key" not in json.dumps(body)
