from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.api.routes import router as api_router, init_orchestration
from app.providers.manager import ProviderManager
from app.services.orchestration import OrchestrationService

app = FastAPI(title="DIA API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)


@app.on_event("startup")
async def startup():
    """Initialize AI providers and orchestration service on startup."""
    provider_manager = ProviderManager()
    orchestration = OrchestrationService(provider_manager)
    init_orchestration(provider_manager, orchestration)


@app.get("/health")
async def health():
    return {"status": "ok", "service": "dia-api"}
