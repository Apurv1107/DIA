from functools import lru_cache
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")
    DATABASE_URL: str = ""
    SUPABASE_URL: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    SUPABASE_DB_URL: str = ""
    JWT_SECRET_KEY: str = "dia-secret-key-change-in-production"

    GROQ_API_KEY: str = ""
    GEMINI_API_KEY: str = ""
    OPENROUTER_API_KEY: str = ""

    LLM_PRIMARY_PROVIDER: str = "groq"
    LLM_FALLBACK_PROVIDER: str = "gemini"

    GROQ_MODEL: str = "qwen/qwen3.8-27b"
    GEMINI_MODEL: str = "gemini-flash-lite-latest"
    OPENROUTER_MODEL: str = "meta-llama/llama-3.1-8b-instruct:free"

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
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def effective_db_url(self) -> str:
        return self.DATABASE_URL or self.SUPABASE_DB_URL


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
