"""Provider Manager — Selection, fallback, retry, and rate-limit handling."""

import asyncio
import json
import logging
from typing import Any, Dict, List, Optional, Type

from app.core.config import settings
from app.providers.base import LLMProvider, LLMResponse, LLMError
from app.providers.groq import GroqProvider
from app.providers.gemini import GeminiProvider
from app.providers.openrouter import OpenRouterProvider

logger = logging.getLogger(__name__)

PROVIDER_CLASSES: Dict[str, Type[LLMProvider]] = {
    "groq": GroqProvider,
    "gemini": GeminiProvider,
    "openrouter": OpenRouterProvider,
}

# Default models per provider (free tier) — overridden by config
DEFAULT_MODELS = {
    "groq": settings.GROQ_MODEL,
    "gemini": settings.GEMINI_MODEL,
    "openrouter": settings.OPENROUTER_MODEL,
}


class ProviderManager:
    """Manages LLM provider selection with fallback and retry logic."""

    def __init__(self):
        self._providers: Dict[str, LLMProvider] = {}
        self._initialize_providers()

    def _initialize_providers(self):
        """Instantiate available providers from config."""
        provider_configs = [
            ("groq", settings.GROQ_API_KEY, settings.LLM_PRIMARY_PROVIDER),
            ("gemini", settings.GEMINI_API_KEY, settings.LLM_FALLBACK_PROVIDER),
            ("openrouter", settings.OPENROUTER_API_KEY, None),
        ]

        for name, api_key, _default in provider_configs:
            if not api_key:
                logger.warning(f"Provider '{name}' has no API key — skipping")
                continue
            if name not in PROVIDER_CLASSES:
                logger.warning(f"Unknown provider '{name}' — skipping")
                continue
            model = DEFAULT_MODELS.get(name, name)
            self._providers[name] = PROVIDER_CLASSES[name](
                api_key=api_key,
                model=model,
            )
            logger.info(f"Provider '{name}' initialized (model: {model})")

        if not self._providers:
            logger.error("No LLM providers configured — AI features will be unavailable")

    def get_primary(self) -> Optional[LLMProvider]:
        """Get the primary provider."""
        return self._providers.get(settings.LLM_PRIMARY_PROVIDER)

    def get_fallback(self) -> Optional[LLMProvider]:
        """Get the fallback provider."""
        return self._providers.get(settings.LLM_FALLBACK_PROVIDER)

    def get_available(self) -> List[str]:
        """List available provider names."""
        return list(self._providers.keys())

    def get_provider(self, name: str) -> Optional[LLMProvider]:
        """Get a specific provider by name."""
        return self._providers.get(name)

    async def generate_with_fallback(
        self,
        prompt: str,
        schema: Optional[Dict[str, Any]] = None,
        temperature: float = 0.3,
        max_tokens: Optional[int] = None,
        max_retries: int = 2,
        retry_delay: float = 1.0,
    ) -> LLMResponse:
        """Generate text with automatic fallback to secondary providers.

        Tries primary first, then fallback, then any other available provider.
        Retries transient failures with bounded retries.
        """
        # Build ordered provider list: primary, fallback, then others
        ordered: List[LLMProvider] = []
        primary = self.get_primary()
        fallback = self.get_fallback()
        if primary:
            ordered.append(primary)
        if fallback and fallback != primary:
            ordered.append(fallback)
        for p in self._providers.values():
            if p not in ordered:
                ordered.append(p)

        if not ordered:
            raise LLMError(
                "No LLM providers available",
                provider="none",
                retryable=False,
            )

        last_error: Optional[LLMError] = None

        for provider in ordered:
            for attempt in range(max_retries + 1):
                try:
                    response = await provider.generate(
                        prompt=prompt,
                        schema=schema,
                        temperature=temperature,
                        max_tokens=max_tokens,
                    )
                    logger.info(
                        f"LLM generation succeeded via {provider.name} "
                        f"(attempt {attempt + 1})"
                    )
                    return response
                except LLMError as e:
                    last_error = e
                    if not e.retryable:
                        # Non-retryable error — try next provider
                        logger.warning(
                            f"Provider {provider.name} non-retryable error: {e}"
                        )
                        break
                    if attempt < max_retries:
                        logger.warning(
                            f"Provider {provider.name} retryable error (attempt "
                            f"{attempt + 1}/{max_retries + 1}): {e}. Retrying..."
                        )
                        await asyncio.sleep(retry_delay * (attempt + 1))
                    else:
                        logger.warning(
                            f"Provider {provider.name} exhausted retries: {e}"
                        )

        # All providers failed
        error_msg = f"All LLM providers failed. Last error: {last_error}"
        logger.error(error_msg)
        raise LLMError(
            error_msg,
            provider="all",
            retryable=False,
        )
