import logging
import os
import secrets
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.core.rate_limit import RateLimitMiddleware, SecurityHeadersMiddleware
from app.api.routes import router as api_router, init_orchestration
from app.execution.router import router as execution_router
from app.ingestion.router import router as ingestion_router
from app.testing.router import router as testing_router
from app.providers.manager import ProviderManager
from app.services.orchestration import OrchestrationService

logger = logging.getLogger(__name__)

app = FastAPI(title="DIA API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
)
app.add_middleware(RateLimitMiddleware)
app.add_middleware(SecurityHeadersMiddleware)

app.include_router(api_router)
app.include_router(execution_router)
app.include_router(ingestion_router)
app.include_router(testing_router)


@app.on_event("startup")
async def startup():
    """Initialize AI providers, security checks, and orchestration service on startup."""
    if settings.RENDER_EXTERNAL_URL and (
        settings.JWT_SECRET_KEY == "dia-secret-key-change-in-production"
        or len(settings.JWT_SECRET_KEY.strip()) < 24
    ):
        logger.critical(
            "Production startup detected weak/default JWT_SECRET_KEY; rotating ephemeral runtime signing secret."
        )
        settings.JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY") or secrets.token_urlsafe(48)

    provider_manager = ProviderManager()
    orchestration = OrchestrationService(provider_manager)
    init_orchestration(provider_manager, orchestration)


@app.get("/health")
async def health():
    return {"status": "ok", "service": "dia-api"}
