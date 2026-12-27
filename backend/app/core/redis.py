import time

from redis import Redis
from redis.backoff import NoBackoff
from redis.retry import Retry

from app.core.config import get_settings

_client: Redis | None = None
_retry_after = 0.0
REDIS_TIMEOUT_SECONDS = 1
REDIS_RETRY_SECONDS = 60


def get_redis() -> Redis | None:
    global _client, _retry_after
    if _client is not None:
        return _client
    if time.monotonic() < _retry_after:
        return None
    try:
        client = Redis.from_url(
            get_settings().redis_url,
            decode_responses=True,
            socket_connect_timeout=REDIS_TIMEOUT_SECONDS,
            socket_timeout=REDIS_TIMEOUT_SECONDS,
            retry=Retry(NoBackoff(), 0),
        )
        client.ping()
        _client = client
        return _client
    except Exception:
        _retry_after = time.monotonic() + REDIS_RETRY_SECONDS
        return None


def cache_get(key: str) -> str | None:
    client = get_redis()
    if client is None:
        return None
    try:
        return client.get(key)
    except Exception:
        return None


def cache_set(key: str, value: str, ttl: int = 30) -> None:
    client = get_redis()
    if client is None:
        return
    try:
        client.setex(key, ttl, value)
    except Exception:
        return


def cache_delete_prefix(prefix: str) -> None:
    client = get_redis()
    if client is None:
        return
    try:
        for key in client.scan_iter(match=f"{prefix}*"):
            client.delete(key)
    except Exception:
        return


def enqueue_job(name: str, payload: str) -> None:
    client = get_redis()
    if client is None:
        return
    try:
        client.lpush("leo:jobs", f"{name}:{payload}")
    except Exception:
        return
