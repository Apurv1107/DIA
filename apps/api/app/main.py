import logging
import os
import secrets
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi.errors import RateLimitExceeded
from sqlalchemy import text

from app.api.feedback_routes import ensure_bug_reports_table, router as feedback_router
from app.api.routes import router as api_router, init_orchestration
from app.core.config import settings, validate_jwt_secret
from app.core.rate_limit import (
    DIARateLimitMiddleware,
    SecurityHeadersMiddleware,
    limiter,
    rate_limit_exceeded_handler,
)
from app.database.session import engine
from app.execution.router import router as execution_router
from app.ingestion.router import router as ingestion_router
from app.providers.manager import ProviderManager
from app.services.orchestration import OrchestrationService
from app.testing.router import router as testing_router

logger = logging.getLogger(__name__)


def _ensure_profile_privacy_columns() -> None:
    """Idempotently add privacy, onboarding, and demo flags on existing databases."""
    if engine is None:
        return
    ddl_statements = (
        "ALTER TABLE profiles ADD COLUMN IF NOT EXISTS portfolio_public BOOLEAN NOT NULL DEFAULT TRUE;",
        "ALTER TABLE profiles ADD COLUMN IF NOT EXISTS allow_cloud_compiler BOOLEAN NOT NULL DEFAULT FALSE;",
        "ALTER TABLE profiles ADD COLUMN IF NOT EXISTS onboarding_completed_at TIMESTAMPTZ NULL;",
        "ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;",
    )
    try:
        with engine.begin() as conn:
            for stmt in ddl_statements:
                conn.execute(text(stmt))
    except Exception as exc:
        logger.warning("Non-fatal schema check skipped: %s", exc)


def _ensure_revoked_tokens_table() -> None:
    """Idempotently create revoked_tokens table so JWT revocation persists across restarts."""
    if engine is None:
        return
    ddl = """
    CREATE TABLE IF NOT EXISTS revoked_tokens (
        jti VARCHAR(64) PRIMARY KEY,
        expires_at TIMESTAMPTZ NOT NULL,
        revoked_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS idx_revoked_tokens_expires_at ON revoked_tokens(expires_at);
    """
    try:
        with engine.begin() as conn:
            conn.execute(text(ddl))
    except Exception as exc:
        logger.warning("Non-fatal revoked_tokens table check skipped: %s", exc)


def _ensure_canonical_analyses_table() -> None:
    """Idempotently create canonical_analyses shared cache table on Neon/Postgres."""
    if engine is None:
        return
    ddl = """
    CREATE TABLE IF NOT EXISTS canonical_analyses (
        canonical_key VARCHAR(160) PRIMARY KEY,
        platform VARCHAR(64),
        problem_identifier VARCHAR(160),
        prompt_version VARCHAR(32) NOT NULL DEFAULT 'v2',
        analysis_json JSONB NOT NULL DEFAULT '{}'::jsonb,
        provider VARCHAR(100),
        model VARCHAR(150),
        hit_count INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS idx_canonical_analyses_platform ON canonical_analyses(platform);
    """
    try:
        with engine.begin() as conn:
            conn.execute(text(ddl))
    except Exception as exc:
        logger.warning("Non-fatal canonical_analyses table check skipped: %s", exc)


@asynccontextmanager
async def lifespan(app_instance: FastAPI):
    """Initialize AI providers, security checks, schema migrations, and orchestration service."""
    validate_jwt_secret()

    _ensure_profile_privacy_columns()
    _ensure_revoked_tokens_table()
    _ensure_canonical_analyses_table()
    ensure_bug_reports_table(engine)
    provider_manager = ProviderManager()
    orchestration = OrchestrationService(provider_manager)
    init_orchestration(provider_manager, orchestration)
    yield


is_production = bool(settings.RENDER_EXTERNAL_URL.strip())
app = FastAPI(
    title="DIA API",
    version="1.1.0",
    docs_url=None if is_production else "/docs",
    redoc_url=None if is_production else "/redoc",
    openapi_url=None if is_production else "/openapi.json",
    lifespan=lifespan,
)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, rate_limit_exceeded_handler)

# Register innermost first so CORSMiddleware is OUTERMOST and wraps 429/error responses cleanly
app.add_middleware(DIARateLimitMiddleware)
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=[
        "Authorization",
        "Content-Type",
        "Accept",
        "X-Request-ID",
        "X-User-LLM-Provider",
        "X-User-LLM-Key",
        "X-User-LLM-Model",
    ],
    expose_headers=["X-Request-ID", "Retry-After"],
)

app.include_router(api_router)
app.include_router(feedback_router, prefix="/api/v1")
app.include_router(execution_router)
app.include_router(ingestion_router)
app.include_router(testing_router)


@app.get("/health")
async def health():
    return {"status": "ok", "service": "dia-api"}
