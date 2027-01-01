import json
import time
from typing import Any, Dict, Optional, Tuple

from app.core.config import settings

_memory_cache: Dict[str, Tuple[float, str]] = {}
_redis_client = None
_redis_checked = False


def _get_redis():
    global _redis_client, _redis_checked
    if _redis_checked:
        return _redis_client
    _redis_checked = True
    if settings.ENV == "test" or not settings.REDIS_URL:
        return None
    try:
        import redis

        client = redis.Redis.from_url(
            settings.REDIS_URL,
            socket_connect_timeout=0.3,
            socket_timeout=0.3,
            decode_responses=True,
        )
        client.ping()
        _redis_client = client
    except Exception:
        _redis_client = None
    return _redis_client


def get_cached_json(key: str) -> Optional[Any]:
    r = _get_redis()
    if r is not None:
        try:
            raw = r.get(key)
            return json.loads(raw) if raw else None
        except Exception:
            pass
    entry = _memory_cache.get(key)
    if not entry:
        return None
    expires_at, raw = entry
    if time.monotonic() > expires_at:
        _memory_cache.pop(key, None)
        return None
    return json.loads(raw)


def set_cached_json(key: str, value: Any, ttl_seconds: int = 60) -> None:
    raw = json.dumps(value)
    r = _get_redis()
    if r is not None:
        try:
            r.setex(key, ttl_seconds, raw)
            return
        except Exception:
            pass
    _memory_cache[key] = (time.monotonic() + ttl_seconds, raw)


def invalidate_prefix(prefix: str) -> None:
    r = _get_redis()
    if r is not None:
        try:
            for k in r.scan_iter(match=f"{prefix}*"):
                r.delete(k)
        except Exception:
            pass
    for k in [k for k in _memory_cache if k.startswith(prefix)]:
        _memory_cache.pop(k, None)
