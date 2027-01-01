import time
from collections import defaultdict, deque
from typing import Deque, Dict

from fastapi import HTTPException, Request, status

from app.core.cache import _get_redis


class SlidingWindowRateLimiter:
    """Sliding-window rate limiter with Redis support for multi-worker scaling and in-memory fallback."""

    def __init__(self, max_requests: int = 120, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._buckets: Dict[str, Deque[float]] = defaultdict(deque)

    def _prune(self, key: str) -> Deque[float]:
        now = time.monotonic()
        bucket = self._buckets[key]
        cutoff = now - self.window_seconds
        while bucket and bucket[0] < cutoff:
            bucket.popleft()
        return bucket

    def ensure_not_limited(self, key: str) -> None:
        r = _get_redis()
        if r is not None:
            try:
                val = r.get(f"rl:{key}")
                if val is not None and int(val) >= self.max_requests:
                    raise HTTPException(
                        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                        detail="Rate limit exceeded. Please retry shortly.",
                    )
                return
            except HTTPException:
                raise
            except Exception:
                pass
        bucket = self._prune(key)
        if len(bucket) >= self.max_requests:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Rate limit exceeded. Please retry shortly.",
            )

    def check(self, key: str) -> None:
        r = _get_redis()
        if r is not None:
            try:
                rkey = f"rl:{key}"
                count = r.incr(rkey)
                if count == 1:
                    r.expire(rkey, self.window_seconds)
                if count > self.max_requests:
                    raise HTTPException(
                        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                        detail="Rate limit exceeded. Please retry shortly.",
                    )
                return
            except HTTPException:
                raise
            except Exception:
                pass
        bucket = self._prune(key)
        if len(bucket) >= self.max_requests:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Rate limit exceeded. Please retry shortly.",
            )
        bucket.append(time.monotonic())


rate_limiter = SlidingWindowRateLimiter(max_requests=180, window_seconds=60)


async def rate_limit_dependency(request: Request) -> None:
    client_ip = request.client.host if request.client else "unknown"
    rate_limiter.check(f"{client_ip}:{request.url.path}")
