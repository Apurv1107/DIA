import logging
import os
import secrets
from functools import lru_cache
from typing import List, Optional

from pydantic_settings import BaseSettings, SettingsConfigDict

_logger = logging.getLogger(__name__)

_WEAK_JWT_SECRETS = {
    "",
    "dia-secret-key-change-in-production",
    "secret",
    "changeme",
    "development",
    "test",
    "jwt-secret",
}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")
    DATABASE_URL: str = ""
    JWT_SECRET_KEY: str = ""
    REDIS_URL: str = ""

    GROQ_API_KEY: str = ""
    GEMINI_API_KEY: str = ""
    OPENROUTER_API_KEY: str = ""
    CEREBRAS_API_KEY: str = ""
    MISTRAL_API_KEY: str = ""

    LLM_PRIMARY_PROVIDER: str = "groq"
    LLM_FALLBACK_PROVIDER: str = "gemini"

    GROQ_MODEL: str = "llama-3.3-70b-versatile"
    GROQ_MODELS: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"
    GEMINI_MODELS: str = ""
    OPENROUTER_MODEL: str = "meta-llama/llama-3.1-8b-instruct:free"
    OPENROUTER_MODELS: str = ""
    CEREBRAS_MODELS: str = "llama-3.3-70b,qwen-3-32b"
    MISTRAL_MODELS: str = "codestral-latest,mistral-small-latest,open-mistral-nemo"

    # Optional self-hosted Ollama / OpenAI-compatible tunnel fallback
    LOCAL_LLM_BASE_URL: str = ""
    LOCAL_LLM_API_KEY: str = ""
    LOCAL_LLM_MODEL: str = "qwen2.5-coder:7b"

    LLM_TIMEOUT: int = 60
    LLM_MAX_RETRIES: int = 2
    LLM_RETRY_DELAY: float = 1.0

    API_URL: str = "http://localhost:8001"
    RENDER_EXTERNAL_URL: str = ""
    FRONTEND_URL: str = "http://localhost:3001"
    CORS_ORIGINS: str = "http://localhost:3001,http://localhost:3000"

    # Optional OAuth 2.0 / OpenID Connect Provider Credentials
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    GITHUB_CLIENT_ID: str = ""
    GITHUB_CLIENT_SECRET: str = ""
    LINKEDIN_CLIENT_ID: str = ""
    LINKEDIN_CLIENT_SECRET: str = ""
    CODEFORCES_CLIENT_ID: str = ""
    CODEFORCES_CLIENT_SECRET: str = ""

    # Bug Report & Notification Email Delivery
    BUG_REPORT_TO_EMAIL: str = "apurv1107@gmail.com"
    BUG_REPORT_FROM_EMAIL: str = "DIA Bug Reports <onboarding@resend.dev>"
    RESEND_API_KEY: str = ""
    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""

    @property
    def cors_origins_list(self) -> List[str]:
        origins: List[str] = []
        for raw in self.CORS_ORIGINS.split(","):
            o = raw.strip().rstrip("/")
            if not o:
                continue
            if o == "*" or "://*." in o:
                _logger.warning("Ignoring unsafe wildcard CORS origin: %s", o)
                continue
            origins.append(o)
        return origins

    @property
    def effective_db_url(self) -> str:
        return self.DATABASE_URL


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()


def validate_jwt_secret(secret: Optional[str] = None) -> str:
    """Validate that JWT_SECRET_KEY is configured and sufficiently strong.

    Rejects empty, weak, or <32-character secrets on all non-test startups.
    Only pytest runs (or explicit DIA_ALLOW_EPHEMERAL_TEST_JWT=1) may auto-generate
    an ephemeral signing secret when no explicit candidate argument is passed.
    """
    candidate = (settings.JWT_SECRET_KEY if secret is None else secret).strip()
    if (
        not candidate
        or len(candidate) < 32
        or candidate.lower() in _WEAK_JWT_SECRETS
    ):
        allow_ephemeral = (
            secret is None
            and (
                bool(os.getenv("PYTEST_CURRENT_TEST"))
                or os.getenv("DIA_ALLOW_EPHEMERAL_TEST_JWT") == "1"
            )
        )
        if allow_ephemeral:
            ephemeral = secrets.token_urlsafe(48)
            settings.JWT_SECRET_KEY = ephemeral
            return ephemeral
        raise RuntimeError(
            "JWT_SECRET_KEY must be set to a strong random secret (>= 32 characters)."
        )
    return candidate
