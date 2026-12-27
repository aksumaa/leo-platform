from __future__ import annotations

import hashlib
import math
import re

import httpx

from app.core.config import get_settings
from app.core.providers import provider_for_url

DIM = 1536
TOKEN_RE = re.compile(r"[A-Za-zА-Яа-яЁё0-9']+")


def local_embed(text: str) -> list[float]:
    vector = [0.0] * DIM
    tokens = TOKEN_RE.findall((text or "").lower())
    grams = tokens + [f"{left} {right}" for left, right in zip(tokens, tokens[1:])]
    for gram in grams:
        digest = hashlib.sha256(gram.encode("utf-8")).digest()
        index = int.from_bytes(digest[:4], "little") % DIM
        sign = 1.0 if digest[4] % 2 == 0 else -1.0
        vector[index] += sign
    norm = math.sqrt(sum(value * value for value in vector)) or 1.0
    return [value / norm for value in vector]


def provider_embed(text: str) -> list[float]:
    settings = get_settings()
    if not settings.ai_configured:
        raise RuntimeError("Embedding provider is not configured")
    response = httpx.post(
        f"{settings.ai_base_url.rstrip('/')}/embeddings",
        headers={"Authorization": f"Bearer {settings.ai_api_key}"},
        json={"model": settings.embedding_model, "input": text[:8000]},
        timeout=30,
    )
    response.raise_for_status()
    payload = response.json()
    vector = payload["data"][0]["embedding"]
    if len(vector) != DIM:
        raise RuntimeError("Embedding dimension does not match the database")
    return vector


def embed_text(text: str) -> tuple[list[float], str]:
    settings = get_settings()
    use_provider = settings.embedding_provider in {"auto", "openai", "openai-compatible"} and settings.ai_configured
    if settings.embedding_provider == "local":
        use_provider = False
    provider = provider_for_url(settings.ai_base_url)
    if settings.embedding_provider == "auto" and provider and provider.name not in {"openai", "openrouter"}:
        use_provider = False
    if use_provider:
        try:
            return provider_embed(text or ""), "provider"
        except Exception:
            # Keep a usable local vector when the remote provider fails. Search reports the kind.
            return local_embed(text or ""), "local"
    return local_embed(text or ""), "local"
