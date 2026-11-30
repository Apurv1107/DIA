"""HTTP security headers & sliding-window rate-limiting ASGI middleware."""

import os
import threading
import time
from collections import defaultdict, deque
from typing import Deque, Dict, Tuple

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from app.core.config import settings


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Attach standard HTTP security headers to every API response."""

    async def dispatch(self, request: Request, call_next) -> Response:
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault(
            "Permissions-Policy",
            "camera=(), microphone=(), geolocation=()",
        )
        if settings.RENDER_EXTERNAL_URL or request.url.scheme == "https":
            response.headers.setdefault(
                "Strict-Transport-Security",
                "max-age=31536000; includeSubDomains",
            )
        return response


class RateLimitMiddleware(BaseHTTPMiddleware):
    """In-memory per-IP sliding-window rate limiter across route groups."""

    _lock = threading.Lock()
    _buckets: Dict[Tuple[str, str], Deque[float]] = defaultdict(deque)

    # (limit, window_seconds)
    GROUP_LIMITS: Dict[str, Tuple[int, int]] = {
        "auth": (20, 60),
        "ai": (25, 60),
        "ingest": (40, 60),
        "execute": (30, 60),
        "default": (240, 60),
    }

    @classmethod
    def reset(cls) -> None:
        """Clear all rate-limit counters (used cleanly by automated test suites)."""
        with cls._lock:
            cls._buckets.clear()

    @staticmethod
    def _client_ip(request: Request) -> str:
        xff = request.headers.get("x-forwarded-for", "")
        if xff:
            return xff.split(",")[0].strip()
        if request.client and request.client.host:
            return request.client.host
        return "127.0.0.1"

    @staticmethod
    def _classify_route(path: str) -> str:
        p = path.lower()
        if p.startswith("/api/v1/auth/login") or p.startswith("/api/v1/auth/register"):
            return "auth"
        if any(
            seg in p
            for seg in ("/analyze", "/visualize", "/audio-explainer")
        ):
            return "ai"
        if p.startswith("/api/v1/ingest"):
            return "ingest"
        if p.startswith("/api/v1/execute"):
            return "execute"
        return "default"

    async def dispatch(self, request: Request, call_next) -> Response:
        if os.getenv("DIA_DISABLE_RATE_LIMIT") == "1" or request.url.path == "/health":
            return await call_next(request)

        group = self._classify_route(request.url.path)
        limit, window = self.GROUP_LIMITS[group]
        key = (self._client_ip(request), group)
        now = time.monotonic()

        with self._lock:
            dq = self._buckets[key]
            cutoff = now - window
            while dq and dq[0] < cutoff:
                dq.popleft()
            if len(dq) >= limit:
                retry_after = max(1, int(dq[0] + window - now) + 1)
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Too many requests. Please slow down."},
                    headers={"Retry-After": str(retry_after)},
                )
            dq.append(now)

        return await call_next(request)
