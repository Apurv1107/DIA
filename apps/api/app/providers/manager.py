"""Provider Manager — Multi-model pool, 429 cooldown circuit breaker, tiered routing & fallback."""

import asyncio
import logging
import re
import threading
import time
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple, Type

from app.core.config import settings
from app.providers.base import LLMError, LLMProvider, LLMResponse
from app.providers.gemini import GeminiProvider
from app.providers.groq import GroqProvider
from app.providers.openai_compat import OpenAICompatibleProvider
from app.providers.openrouter import OpenRouterProvider

logger = logging.getLogger(__name__)

PROVIDER_CLASSES: Dict[str, Type[LLMProvider]] = {
    "groq": GroqProvider,
    "gemini": GeminiProvider,
    "openrouter": OpenRouterProvider,
}

DEFAULT_MODELS = {
    "groq": settings.GROQ_MODEL,
    "gemini": settings.GEMINI_MODEL,
    "openrouter": settings.OPENROUTER_MODEL,
}

_FAST_MODEL_RE = re.compile(
    r"(?:^|[-_/.:])(8b|lite|mini|small|nemo|flash-lite)(?:$|[-_/.:])",
    re.IGNORECASE,
)


def _infer_tier(model_name: str) -> str:
    """Classify lightweight/mini models as 'fast' using delimited tokens so 'gemini' != 'mini'."""
    if _FAST_MODEL_RE.search(model_name or ""):
        return "fast"
    return "heavy"


def _dedup_models(primary_single: str, csv_models: str, extras: List[str]) -> List[str]:
    candidates: List[str] = []
    if csv_models.strip():
        candidates.extend([m.strip() for m in csv_models.split(",") if m.strip()])
    if primary_single.strip():
        candidates.insert(0, primary_single.strip()) if not csv_models.strip() else candidates.append(primary_single.strip())
    candidates.extend(extras)
    seen = set()
    out: List[str] = []
    for m in candidates:
        if m and m not in seen:
            seen.add(m)
            out.append(m)
    return out


@dataclass
class ProviderSlot:
    provider_name: str
    model: str
    tier: str
    client: LLMProvider


class ProviderManager:
    """Manages multi-provider / multi-model LLM execution with 429 cooldown circuit breaker."""

    DEFAULT_COOLDOWN_SECONDS = 60.0
    MIN_COOLDOWN_SECONDS = 30.0
    MAX_COOLDOWN_SECONDS = 600.0

    def __init__(self):
        self._providers: Dict[str, LLMProvider] = {}
        self._slots: List[ProviderSlot] = []
        self._cooldowns: Dict[Tuple[str, str], float] = {}
        self._lock = threading.Lock()
        self._initialize_providers()

    def _add_slot(self, provider_name: str, model: str, client: LLMProvider) -> None:
        tier = _infer_tier(model)
        self._slots.append(
            ProviderSlot(
                provider_name=provider_name,
                model=model,
                tier=tier,
                client=client,
            )
        )
        if provider_name not in self._providers:
            self._providers[provider_name] = client

    def _initialize_providers(self):
        """Instantiate configured provider/model slots from settings."""
        groq_models = _dedup_models(
            settings.GROQ_MODEL,
            settings.GROQ_MODELS,
            ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"],
        )
        gemini_models = _dedup_models(
            settings.GEMINI_MODEL,
            settings.GEMINI_MODELS,
            ["gemini-2.5-flash", "gemini-2.5-flash-lite"],
        )
        openrouter_models = _dedup_models(
            settings.OPENROUTER_MODEL,
            settings.OPENROUTER_MODELS,
            ["qwen/qwen3-coder:free", "meta-llama/llama-3.3-70b-instruct:free"],
        )
        cerebras_models = _dedup_models("", settings.CEREBRAS_MODELS, ["llama-3.3-70b", "qwen-3-32b"])
        mistral_models = _dedup_models("", settings.MISTRAL_MODELS, ["mistral-small-latest", "open-mistral-nemo"])

        catalog: Dict[str, Tuple[str, List[str]]] = {
            "groq": (settings.GROQ_API_KEY, groq_models),
            "gemini": (settings.GEMINI_API_KEY, gemini_models),
            "openrouter": (settings.OPENROUTER_API_KEY, openrouter_models),
            "cerebras": (settings.CEREBRAS_API_KEY, cerebras_models),
            "mistral": (settings.MISTRAL_API_KEY, mistral_models),
        }

        order: List[str] = []
        for pname in (
            settings.LLM_PRIMARY_PROVIDER,
            settings.LLM_FALLBACK_PROVIDER,
            "groq",
            "gemini",
            "openrouter",
            "cerebras",
            "mistral",
        ):
            clean = (pname or "").strip().lower()
            if clean and clean not in order:
                order.append(clean)

        for pname in order:
            api_key, models = catalog.get(pname, ("", []))
            if not api_key or not api_key.strip():
                logger.warning("Provider '%s' has no API key — skipping", pname)
                continue
            key_clean = api_key.strip()
            for model in models:
                if pname == "groq":
                    client: LLMProvider = GroqProvider(api_key=key_clean, model=model, timeout=settings.LLM_TIMEOUT)
                elif pname == "gemini":
                    client = GeminiProvider(api_key=key_clean, model=model, timeout=settings.LLM_TIMEOUT)
                elif pname == "openrouter":
                    client = OpenRouterProvider(api_key=key_clean, model=model, timeout=settings.LLM_TIMEOUT)
                elif pname == "cerebras":
                    client = OpenAICompatibleProvider(
                        api_key=key_clean,
                        model=model,
                        base_url="https://api.cerebras.ai/v1",
                        provider_name="cerebras",
                        timeout=settings.LLM_TIMEOUT,
                    )
                elif pname == "mistral":
                    client = OpenAICompatibleProvider(
                        api_key=key_clean,
                        model=model,
                        base_url="https://api.mistral.ai/v1",
                        provider_name="mistral",
                        timeout=settings.LLM_TIMEOUT,
                    )
                else:
                    continue
                self._add_slot(pname, model, client)
            logger.info("Provider '%s' initialized (%d model slot(s))", pname, len(models))

        local_url = settings.LOCAL_LLM_BASE_URL.strip()
        if local_url:
            local_model = settings.LOCAL_LLM_MODEL.strip() or "qwen2.5-coder:7b"
            local_client = OpenAICompatibleProvider(
                api_key=settings.LOCAL_LLM_API_KEY.strip() or "ollama",
                model=local_model,
                base_url=local_url,
                provider_name="local_tunnel",
                timeout=max(settings.LLM_TIMEOUT, 90),
            )
            self._add_slot("local_tunnel", local_model, local_client)
            logger.info("Provider 'local_tunnel' initialized (model: %s)", local_model)

        if not self._slots:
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

    def clear_cooldowns(self) -> None:
        """Clear all 429 cooldown timers cleanly (used by tests or admin resets)."""
        with self._lock:
            self._cooldowns.clear()

    def _mark_cooldown(self, provider_name: str, model: str, retry_after: Optional[float]) -> float:
        duration = max(retry_after or self.DEFAULT_COOLDOWN_SECONDS, self.MIN_COOLDOWN_SECONDS)
        duration = min(duration, self.MAX_COOLDOWN_SECONDS)
        expires_at = time.monotonic() + duration
        with self._lock:
            self._cooldowns[(provider_name, model)] = expires_at
        return duration

    def _cooldown_remaining(self, provider_name: str, model: str) -> float:
        now = time.monotonic()
        with self._lock:
            expires_at = self._cooldowns.get((provider_name, model), 0.0)
            if expires_at <= now:
                self._cooldowns.pop((provider_name, model), None)
                return 0.0
            return expires_at - now

    def get_status(self) -> List[Dict[str, Any]]:
        """Return non-secret operational status across configured provider/model slots."""
        out: List[Dict[str, Any]] = []
        for slot in self._slots:
            rem = self._cooldown_remaining(slot.provider_name, slot.model)
            out.append(
                {
                    "provider": slot.provider_name,
                    "model": slot.model,
                    "tier": slot.tier,
                    "available": rem <= 0.0,
                    "cooldown_remaining_sec": round(rem, 1) if rem > 0 else 0,
                }
            )
        return out

    def _ordered_slots(self, tier: str = "heavy") -> List[ProviderSlot]:
        """Order active slots prioritizing requested tier and avoiding cooling slots."""
        if not self._slots:
            return []

        want_tier = "fast" if tier == "fast" else "heavy"
        # Tier preference first, preserving provider priority within each tier
        tier_preferred = [s for s in self._slots if s.tier == want_tier] + [
            s for s in self._slots if s.tier != want_tier
        ]

        active: List[ProviderSlot] = []
        cooling: List[Tuple[float, ProviderSlot]] = []
        for slot in tier_preferred:
            rem = self._cooldown_remaining(slot.provider_name, slot.model)
            if rem <= 0.0:
                active.append(slot)
            else:
                cooling.append((rem, slot))

        if active:
            return active
        # If every slot is cooling, try the slot(s) expiring soonest
        cooling.sort(key=lambda item: item[0])
        return [slot for _, slot in cooling]

    async def generate_with_fallback(
        self,
        prompt: str,
        schema: Optional[Dict[str, Any]] = None,
        temperature: float = 0.3,
        max_tokens: Optional[int] = None,
        max_retries: int = 1,
        retry_delay: float = 1.0,
        tier: str = "heavy",
        provider_override: Optional[LLMProvider] = None,
    ) -> LLMResponse:
        """Generate text with multi-model failover, 429 cooldown breaker, and optional BYOK override."""
        if provider_override is not None:
            last_err: Optional[LLMError] = None
            for attempt in range(max_retries + 1):
                try:
                    return await provider_override.generate(
                        prompt=prompt,
                        schema=schema,
                        temperature=temperature,
                        max_tokens=max_tokens,
                    )
                except LLMError as exc:
                    last_err = exc
                    if exc.status_code == 429 or not exc.retryable or attempt >= max_retries:
                        raise
                    await asyncio.sleep(retry_delay * (attempt + 1))
            raise last_err or LLMError("BYOK provider generation failed", provider=provider_override.name)

        ordered = self._ordered_slots(tier=tier)
        if not ordered:
            raise LLMError(
                "No LLM providers available",
                provider="none",
                retryable=False,
            )

        last_error: Optional[LLMError] = None
        all_429 = True

        for slot in ordered:
            provider = slot.client
            for attempt in range(max_retries + 1):
                try:
                    response = await provider.generate(
                        prompt=prompt,
                        schema=schema,
                        temperature=temperature,
                        max_tokens=max_tokens,
                    )
                    logger.info(
                        "LLM generation succeeded via %s/%s (tier=%s, attempt=%d)",
                        slot.provider_name,
                        slot.model,
                        slot.tier,
                        attempt + 1,
                    )
                    return response
                except LLMError as e:
                    last_error = e
                    if e.status_code == 429:
                        cd = self._mark_cooldown(slot.provider_name, slot.model, e.retry_after_seconds)
                        logger.warning(
                            "Provider %s/%s hit HTTP 429; cooling down %.0fs and failing over immediately",
                            slot.provider_name,
                            slot.model,
                            cd,
                        )
                        break  # Immediately move to next non-cooling model/provider
                    all_429 = False
                    if not e.retryable:
                        logger.warning("Provider %s/%s non-retryable error: %s", slot.provider_name, slot.model, e)
                        break
                    if attempt < max_retries:
                        logger.warning(
                            "Provider %s/%s transient error (attempt %d/%d): %s",
                            slot.provider_name,
                            slot.model,
                            attempt + 1,
                            max_retries + 1,
                            e,
                        )
                        await asyncio.sleep(retry_delay * (attempt + 1))
                    else:
                        logger.warning("Provider %s/%s exhausted retries: %s", slot.provider_name, slot.model, e)

        error_msg = f"All LLM providers failed. Last error: {last_error}"
        logger.error(error_msg)
        raise LLMError(
            error_msg,
            provider="all",
            status_code=429 if all_429 else (last_error.status_code if last_error else None),
            retryable=False,
        )
