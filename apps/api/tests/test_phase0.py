"""Phase 0 verification tests."""
import asyncio

from app.main import app, health
from app.core.config import settings


def test_health_endpoint():
    result = asyncio.run(health())
    assert result == {"status": "ok", "service": "dia-api"}, f"Unexpected: {result}"
    print("PASS: health endpoint returns correct response")


def test_routes_registered():
    route_paths = {getattr(r, "path", None) for r in app.routes} | set(app.openapi().get("paths", {}).keys())
    assert "/health" in route_paths, "/health route missing"
    assert "/api/v1/me" in route_paths, "/api/v1/me route missing"
    assert "/api/v1/auth/login" in route_paths, "/api/v1/auth/login route missing"
    assert "/api/v1/revisions" in route_paths, "/api/v1/revisions route missing"
    print("PASS: required routes registered")


def test_cors_config():
    origins = settings.cors_origins_list
    assert isinstance(origins, list), "cors_origins_list should be a list"
    print(f"PASS: CORS origins configured: {origins}")


def test_provider_config():
    assert settings.LLM_PRIMARY_PROVIDER, "primary provider not set"
    assert settings.LLM_FALLBACK_PROVIDER, "fallback provider not set"
    print(f"PASS: primary={settings.LLM_PRIMARY_PROVIDER}, fallback={settings.LLM_FALLBACK_PROVIDER}")


if __name__ == "__main__":
    test_health_endpoint()
    test_routes_registered()
    test_cors_config()
    test_provider_config()
    print("\nAll Phase 0 verification tests PASSED")
