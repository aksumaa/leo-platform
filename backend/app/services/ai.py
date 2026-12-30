from __future__ import annotations

import logging
import re

import httpx
from fastapi import HTTPException, status

from app.core.config import get_settings
from app.core.providers import GEMINI_NATIVE_URL, key_format, provider_label
from app.services.metering import record_chat

logger = logging.getLogger("leo.ai")
_resolved_models: dict[str, str] = {}
NON_CHAT_WORDS = (
    "embed", "whisper", "tts", "audio", "image", "guard", "moderation", "transcri", "realtime",
    "dall-e", "veo", "imagen", "speech", "rerank", "search", "robotics", "lyria", "aqa", "orpheus",
    "live", "batch", "video", "banana", "decision", "genie", "omni",
)
PREFERRED_CHAT_WORDS = ("helium", "flash", "mini", "gpt-oss", "llama", "haiku", "qwen", "instruct")

SYSTEM_PROMPT = """You are LEO, a private personal knowledge assistant.
Answer only from the retrieved personal materials supplied in the context.
If the materials do not contain the answer, say that the saved materials do not contain it.
Never invent memories, quotes, or facts that are not in the retrieved materials.
Distinguish what the user saved from any suggestion you add.
Preserve the user's own wording and voice when helping with writing.
Do not claim to remember anything that was not retrieved.
"""


class AIUnavailable(HTTPException):
    def __init__(self, detail: str = "AI generation is not configured. Add AI_API_KEY on the backend.") -> None:
        super().__init__(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=detail)


def require_ai() -> None:
    if not get_settings().ai_configured:
        raise AIUnavailable()


def complete(messages: list[dict[str, str]], *, temperature: float = 0.2) -> str:
    settings = get_settings()
    require_ai()
    if settings.ai_provider == "anthropic":
        return _anthropic(messages, temperature)
    if provider_label(settings.ai_base_url) == "gemini":
        return _gemini(messages)
    return _openai_compatible(messages, temperature)


def provider_error_code(response: httpx.Response) -> str:
    """Return a short, non-secret error identifier from a provider response."""
    try:
        payload = response.json()
    except ValueError:
        return ""
    if isinstance(payload, list) and payload:
        payload = payload[0]
    error = payload.get("error") if isinstance(payload, dict) else None
    if not isinstance(error, dict):
        return ""
    for key in ("code", "type", "status"):
        value = error.get(key)
        if isinstance(value, str) and re.fullmatch(r"[A-Za-z0-9_.-]{1,48}", value):
            return value
    return ""


def rejection_reason(response: httpx.Response, base_url: str, key: str) -> str:
    reason = f"{response.status_code} {provider_error_code(response)}".strip()
    if response.status_code in {401, 403}:
        reason += f"; provider {provider_label(base_url)}, key format {key_format(key)}"
    return reason


def _rejection(response: httpx.Response) -> HTTPException:
    settings = get_settings()
    reason = rejection_reason(response, settings.ai_base_url, settings.ai_api_key)
    logger.warning("AI provider rejected the request: %s", reason)
    return HTTPException(status_code=502, detail=f"The AI provider rejected the request ({reason})")


def _chat(model: str, messages: list[dict[str, str]], temperature: float | None) -> httpx.Response:
    settings = get_settings()
    body: dict = {"model": model, "messages": [{"role": "system", "content": SYSTEM_PROMPT}, *messages]}
    if model.rsplit("/", 1)[-1].lower().startswith("gpt-6-luna"):
        if provider_label(settings.ai_base_url) == "openai":
            # Luna reasons by default and accepts temperature only with reasoning off.
            body["reasoning_effort"] = "none"
        else:
            temperature = None
    if temperature is not None:
        body["temperature"] = temperature
    try:
        return httpx.post(
            f"{settings.ai_base_url.rstrip('/')}/chat/completions",
            headers={"Authorization": f"Bearer {settings.ai_api_key}"},
            json=body,
            timeout=60,
        )
    except httpx.TimeoutException:
        raise HTTPException(status_code=504, detail="The AI provider took too long to respond") from None
    except httpx.HTTPError as exc:
        logger.warning("AI provider unreachable: %s", type(exc).__name__)
        raise HTTPException(status_code=502, detail="The AI provider could not be reached") from None


def _fallback_model(current: str) -> str | None:
    settings = get_settings()
    try:
        response = httpx.get(
            f"{settings.ai_base_url.rstrip('/')}/models",
            headers={"Authorization": f"Bearer {settings.ai_api_key}"},
            timeout=10,
        )
        if response.status_code >= 400:
            return None
        ids = [str(item.get("id", "")).removeprefix("models/") for item in response.json().get("data", [])]
    except (httpx.HTTPError, ValueError, AttributeError):
        return None
    candidates = [
        model
        for model in ids
        if model and model != current and not any(word in model.lower() for word in NON_CHAT_WORDS)
    ]
    for preferred in PREFERRED_CHAT_WORDS:
        for model in candidates:
            if preferred in model.lower():
                return model
    return candidates[0] if candidates else None


def _openai_compatible(messages: list[dict[str, str]], temperature: float) -> str:
    settings = get_settings()
    model = _resolved_models.get(settings.ai_model, settings.ai_model)
    response = _chat(model, messages, temperature)
    if response.status_code == 400 and "temperature" in response.text.lower():
        response = _chat(model, messages, None)
    if response.status_code in {400, 404} and "model" in response.text.lower():
        fallback = _fallback_model(model)
        if fallback:
            retry = _chat(fallback, messages, None)
            if retry.status_code < 400:
                _resolved_models[settings.ai_model] = fallback
                response = retry
                model = fallback
    if response.status_code >= 400:
        raise _rejection(response)
    try:
        payload = response.json()
        record_chat(model, payload)
        content = payload["choices"][0]["message"]["content"]
        if isinstance(content, list):
            content = "".join(part.get("text", "") for part in content if isinstance(part, dict))
        return content.strip()
    except (ValueError, KeyError, IndexError, TypeError, AttributeError) as exc:
        raise HTTPException(status_code=502, detail="The AI provider returned an unexpected response") from exc


def _anthropic(messages: list[dict[str, str]], temperature: float) -> str:
    settings = get_settings()
    system = SYSTEM_PROMPT
    converted = []
    for message in messages:
        if message["role"] == "system":
            system = message["content"]
        else:
            converted.append({"role": message["role"], "content": message["content"]})
    response = httpx.post(
        "https://api.anthropic.com/v1/messages",
        headers={
            "x-api-key": settings.ai_api_key,
            "anthropic-version": "2023-06-01",
        },
        json={
            "model": settings.ai_model or "claude-3-5-haiku-latest",
            "max_tokens": 1200,
            "temperature": temperature,
            "system": system,
            "messages": converted,
        },
        timeout=60,
    )
    if response.status_code >= 400:
        raise _rejection(response)
    payload = response.json()
    record_chat(settings.ai_model or "claude-3-5-haiku-latest", payload)
    try:
        return "".join(block.get("text", "") for block in payload["content"]).strip()
    except (KeyError, TypeError) as exc:
        raise HTTPException(status_code=502, detail="The AI provider returned an unexpected response") from exc


def gemini_text(payload: dict) -> str:
    parts = payload["candidates"][0]["content"]["parts"]
    return "".join(part.get("text", "") for part in parts if not part.get("thought")).strip()


def _gemini_generate(model: str, body: dict) -> httpx.Response:
    settings = get_settings()
    try:
        return httpx.post(
            f"{GEMINI_NATIVE_URL}/models/{model.removeprefix('models/')}:generateContent",
            headers={"x-goog-api-key": settings.ai_api_key},
            json=body,
            timeout=90,
        )
    except httpx.TimeoutException:
        raise HTTPException(status_code=504, detail="The AI provider took too long to respond") from None
    except httpx.HTTPError as exc:
        logger.warning("AI provider unreachable: %s", type(exc).__name__)
        raise HTTPException(status_code=502, detail="The AI provider could not be reached") from None


def _gemini(messages: list[dict[str, str]]) -> str:
    """Use the native Gemini API, which accepts both AIza and AQ. key formats."""
    settings = get_settings()
    system = [SYSTEM_PROMPT]
    contents = []
    for message in messages:
        if message["role"] == "system":
            system.append(message["content"])
            continue
        role = "model" if message["role"] == "assistant" else "user"
        contents.append({"role": role, "parts": [{"text": message["content"]}]})
    body = {"systemInstruction": {"parts": [{"text": "\n\n".join(system)}]}, "contents": contents}

    model = _resolved_models.get(settings.ai_model, settings.ai_model)
    if model == "gemini-helium":
        response = _gemini_generate(model, {**body, "generationConfig": {"thinkingConfig": {"thinkingLevel": "low"}}})
        if response.status_code == 400 and "thinking" in response.text.lower():
            response = _gemini_generate(model, body)
    else:
        response = _gemini_generate(model, body)
    if response.status_code == 404 and model != "gemini-flash-latest":
        retry = _gemini_generate("gemini-flash-latest", body)
        if retry.status_code < 400:
            _resolved_models[settings.ai_model] = "gemini-flash-latest"
            response = retry
            model = "gemini-flash-latest"
    if response.status_code >= 400:
        raise _rejection(response)
    try:
        payload = response.json()
        record_chat(model, payload)
        text = gemini_text(payload)
    except (ValueError, KeyError, IndexError, TypeError, AttributeError) as exc:
        raise HTTPException(status_code=502, detail="The AI provider returned an unexpected response") from exc
    if not text:
        raise HTTPException(status_code=502, detail="The AI provider returned an unexpected response")
    return text
