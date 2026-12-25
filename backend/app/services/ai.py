from __future__ import annotations

import httpx
from fastapi import HTTPException, status

from app.core.config import get_settings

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
    return _openai_compatible(messages, temperature)


def _openai_compatible(messages: list[dict[str, str]], temperature: float) -> str:
    settings = get_settings()
    response = httpx.post(
        f"{settings.ai_base_url.rstrip('/')}/chat/completions",
        headers={"Authorization": f"Bearer {settings.ai_api_key}"},
        json={
            "model": settings.ai_model,
            "temperature": temperature,
            "messages": [{"role": "system", "content": SYSTEM_PROMPT}, *messages],
        },
        timeout=60,
    )
    if response.status_code >= 400:
        raise HTTPException(status_code=502, detail="The AI provider rejected the request")
    payload = response.json()
    try:
        return payload["choices"][0]["message"]["content"].strip()
    except (KeyError, IndexError, TypeError) as exc:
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
        raise HTTPException(status_code=502, detail="The AI provider rejected the request")
    payload = response.json()
    try:
        return "".join(block.get("text", "") for block in payload["content"]).strip()
    except (KeyError, TypeError) as exc:
        raise HTTPException(status_code=502, detail="The AI provider returned an unexpected response") from exc
