"""Gemini Provider — Fallback free-tier inference via Google AI Studio."""

import json
import logging
import re
from typing import Any, Dict, Optional

import httpx

from app.providers.base import LLMProvider, LLMResponse, LLMError, parse_retry_after

logger = logging.getLogger(__name__)

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta"
_KEY_SCRUB_RE = re.compile(r"([?&]key=)[^&\s]+", re.IGNORECASE)


def _scrub_secret_params(text: str) -> str:
    return _KEY_SCRUB_RE.sub(r"\1[REDACTED]", text or "")


class GeminiProvider(LLMProvider):
    """Google Gemini API provider."""

    @property
    def name(self) -> str:
        return "gemini"

    async def generate(
        self,
        prompt: str,
        schema: Optional[Dict[str, Any]] = None,
        temperature: float = 0.3,
        max_tokens: Optional[int] = None,
    ) -> LLMResponse:
        # Gemini model naming: models/{model}
        model_name = self.model if self.model.startswith("models/") else f"models/{self.model}"
        url = f"{GEMINI_API_BASE}/{model_name}:generateContent"
        headers = {
            "x-goog-api-key": self.api_key,
            "Content-Type": "application/json",
        }

        payload: Dict[str, Any] = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "temperature": temperature,
            },
        }

        if max_tokens:
            payload["generationConfig"]["maxOutputTokens"] = max_tokens

        # Structured output: Gemini supports responseMimeType application/json.
        # Avoid passing raw Pydantic Draft 2020-12 schema ($defs/title/default) to responseSchema,
        # which Gemini REST API rejects with HTTP 400.
        if schema:
            payload["generationConfig"]["responseMimeType"] = "application/json"
            prompt_with_schema = (
                f"{prompt}\n\n"
                f"Respond ONLY with a valid JSON object matching this JSON Schema:\n{json.dumps(schema)}"
            )
            payload["contents"] = [{"parts": [{"text": prompt_with_schema}]}]

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                resp = await client.post(url, headers=headers, json=payload)
        except httpx.TimeoutException as e:
            raise LLMError(
                f"Gemini request timed out after {self.timeout}s",
                provider="gemini",
                retryable=True,
            ) from e
        except httpx.RequestError as e:
            logger.warning("Gemini request failed: %s", _scrub_secret_params(str(e)))
            raise LLMError(
                "Gemini request failed due to network error",
                provider="gemini",
                retryable=True,
            ) from e

        if resp.status_code == 429:
            raise LLMError(
                "Gemini rate limit exceeded",
                provider="gemini",
                status_code=429,
                retryable=True,
                retry_after_seconds=parse_retry_after(resp.headers),
            )
        if resp.status_code >= 500:
            logger.warning(
                "Gemini server error (%s): %s",
                resp.status_code,
                _scrub_secret_params(resp.text[:250]),
            )
            raise LLMError(
                f"Gemini server error: {resp.status_code}",
                provider="gemini",
                status_code=resp.status_code,
                retryable=True,
            )
        if resp.status_code >= 400:
            logger.warning(
                "Gemini client error (%s): %s",
                resp.status_code,
                _scrub_secret_params(resp.text[:250]),
            )
            raise LLMError(
                f"Gemini API error (status {resp.status_code})",
                provider="gemini",
                status_code=resp.status_code,
                retryable=False,
            )

        data = resp.json()

        try:
            content = data["candidates"][0]["content"]["parts"][0]["text"]
        except (KeyError, IndexError) as e:
            logger.warning(
                "Unexpected Gemini response shape (keys=%s)",
                list(data.keys()) if isinstance(data, dict) else type(data).__name__,
            )
            raise LLMError(
                "Gemini API returned an unexpected response format",
                provider="gemini",
                retryable=False,
            ) from e

        usage = data.get("usageMetadata", {})
        return LLMResponse(
            content=content,
            model=model_name,
            provider="gemini",
            input_tokens=usage.get("promptTokenCount"),
            output_tokens=usage.get("candidatesTokenCount"),
            raw=data,
        )
