"""HTTP security headers, X-Request-ID correlation & slowapi rate-limiting."""

import logging
import os
import re
import uuid
from typing import Dict, Tuple

from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response
from starlette.routing import Match

from app.core.config import settings

logger = logging.getLogger(__name__)
_SAFE_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9._-]{1,64}$")


def _client_ip(request: Request) -> str:
    """Extract client IP safely (Cloudflare / X-Real-IP / rightmost proxy-appended XFF)."""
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


def _rate_limit_storage_uri() -> str:
    redis_url = settings.REDIS_URL.strip()
    if redis_url:
        return redis_url
    return "memory://"


limiter = Limiter(
    key_func=_client_ip,
    storage_uri=_rate_limit_storage_uri(),
    headers_enabled=False,
    default_limits=["240/minute"],
)


def _extract_retry_after(exc: RateLimitExceeded) -> str:
    """Compute Retry-After seconds from RateLimitExceeded limit metadata."""
    try:
        limit_obj = getattr(exc, "limit", None)
        if limit_obj and hasattr(limit_obj, "limit"):
            granularity = getattr(limit_obj.limit, "granularity", None)
            if granularity and len(granularity) >= 1:
                seconds = int(granularity[0])
                if seconds > 0:
                    return str(seconds)
    except Exception:
        pass
    return "60"


def rate_limit_exceeded_handler(request: Request, exc: RateLimitExceeded) -> JSONResponse:
    """Return consistent JSON 429 response with Retry-After header."""
    return JSONResponse(
        status_code=429,
        content={"detail": "Too many requests. Please slow down."},
        headers={"Retry-After": _extract_retry_after(exc)},
    )


def reset_rate_limits() -> None:
    """Reset limiter counters cleanly (used between automated test cases)."""
    try:
        storage = getattr(limiter, "_storage", None)
        if storage is not None and hasattr(storage, "reset"):
            storage.reset()
    except Exception as exc:
        logger.debug("Rate limit storage reset skipped: %s", exc)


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


def _find_route_endpoint(routes, scope):
    """Resolve endpoint callable recursively across FastAPI 0.165 _IncludedRouter trees."""
    for route in routes:
        if hasattr(route, "effective_candidates"):
            found = _find_route_endpoint(route.effective_candidates(), scope)
            if found is not None:
                return found
            continue
        match, _ = route.matches(scope)
        if match == Match.FULL and hasattr(route, "endpoint"):
            return route.endpoint
    return None


class DIARateLimitMiddleware(SlowAPIMiddleware):
    """SlowAPI middleware with safe exemptions for OPTIONS preflight, /health, and test toggle."""

    GROUP_LIMITS: Dict[str, Tuple[int, int]] = {
        "auth": (20, 60),
        "ai": (15, 60),
        "ingest": (20, 60),
        "execute": (20, 60),
        "testing": (10, 60),
        "feedback": (5, 300),
        "default": (240, 60),
    }

    @classmethod
    def reset(cls) -> None:
        reset_rate_limits()

    async def dispatch(self, request: Request, call_next) -> Response:
        if (
            os.getenv("DIA_DISABLE_RATE_LIMIT") == "1"
            or request.method == "OPTIONS"
            or request.url.path == "/health"
        ):
            return await call_next(request)

        handler = _find_route_endpoint(request.app.routes, request.scope)
        if handler is not None:
            route_name = f"{handler.__module__}.{handler.__name__}"
            if route_name in limiter._exempt_routes:
                return await call_next(request)

        try:
            # Enforce both route-level @limiter.limit decorators and default limits
            # BEFORE FastAPI dependency injection (get_db/get_current_user) so failing
            # dependencies (e.g. 503/401) cannot bypass rate limiting or cause double-checks.
            limiter._check_request_limit(request, handler, in_middleware=False)
            request.state._rate_limiting_complete = True
        except RateLimitExceeded as exc:
            return rate_limit_exceeded_handler(request, exc)

        return await call_next(request)


RateLimitMiddleware = DIARateLimitMiddleware
