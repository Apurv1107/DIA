"""HTTP security headers, X-Request-ID correlation & bounded sliding-window rate-limiting."""

import os
import re
import threading
import time
import uuid
from collections import OrderedDict, deque
from typing import Deque, Dict, Tuple

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from app.core.config import settings

_SAFE_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9._-]{1,64}$")


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Attach standard HTTP security headers and X-Request-ID correlation to every API response."""

    async def dispatch(self, request: Request, call_next) -> Response:
        incoming_id = (request.headers.get("x-request-id") or "").strip()
        req_id = incoming_id if _SAFE_REQUEST_ID_RE.fullmatch(incoming_id) else uuid.uuid4().hex[:16]
        request.state.request_id = req_id

        response = await call_next(request)
        response.headers.setdefault("X-Request-ID", req_id)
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
    """In-memory bounded per-IP sliding-window rate limiter across route groups."""

    MAX_TRACKED_KEYS = 10_000
    _lock = threading.Lock()
    _buckets: "OrderedDict[Tuple[str, str], Deque[float]]" = OrderedDict()

    # (limit, window_seconds)
    GROUP_LIMITS: Dict[str, Tuple[int, int]] = {
        "auth": (20, 60),
        "ai": (25, 60),
        "ingest": (40, 60),
        "execute": (30, 60),
        "feedback": (5, 300),
        "default": (240, 60),
    }

    @classmethod
    def reset(cls) -> None:
        """Clear all rate-limit counters (used cleanly by automated test suites)."""
        with cls._lock:
            cls._buckets.clear()

    @staticmethod
    def _client_ip(request: Request) -> str:
        # Prefer Cloudflare edge IP or proxy-appended rightmost IP (never leftmost spoofable XFF)
        cf_ip = (request.headers.get("cf-connecting-ip") or "").strip()
        if cf_ip:
            return cf_ip
        real_ip = (request.headers.get("x-real-ip") or "").strip()
        if real_ip:
            return real_ip
        xff = request.headers.get("x-forwarded-for", "")
        if xff:
            parts = [p.strip() for p in xff.split(",") if p.strip()]
            if parts:
                return parts[-1]
        if request.client and request.client.host:
            return request.client.host
        return "127.0.0.1"

    @staticmethod
    def _classify_route(path: str) -> str:
        p = path.lower()
        if p.startswith("/api/v1/auth/login") or p.startswith("/api/v1/auth/register") or p.startswith("/api/v1/auth/demo-session"):
            return "auth"
        if any(
            seg in p
            for seg in ("/analyze", "/visualize", "/audio-explainer", "/review-code")
        ):
            return "ai"
        if p.startswith("/api/v1/ingest"):
            return "ingest"
        if p.startswith("/api/v1/execute"):
            return "execute"
        if p.startswith("/api/v1/feedback"):
            return "feedback"
        return "default"

    async def dispatch(self, request: Request, call_next) -> Response:
        if (
            os.getenv("DIA_DISABLE_RATE_LIMIT") == "1"
            or request.method == "OPTIONS"
            or request.url.path == "/health"
        ):
            return await call_next(request)

        group = self._classify_route(request.url.path)
        limit, window = self.GROUP_LIMITS[group]
        key = (self._client_ip(request), group)
        now = time.monotonic()

        with self._lock:
            if key in self._buckets:
                self._buckets.move_to_end(key)
            else:
                if len(self._buckets) >= self.MAX_TRACKED_KEYS:
                    self._buckets.popitem(last=False)
                self._buckets[key] = deque()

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
