"""OpenRouter Provider — Fallback free model routes."""

import json
import logging
from typing import Any, Dict, Optional

import httpx

from app.providers.base import LLMProvider, LLMResponse, LLMError

logger = logging.getLogger(__name__)

OPENROUTER_API_BASE = "https://openrouter.ai/api/v1/chat/completions"


class OpenRouterProvider(LLMProvider):
    """OpenRouter API provider for free model routes."""

    @property
    def name(self) -> str:
        return "openrouter"

    async def generate(
        self,
        prompt: str,
        schema: Optional[Dict[str, Any]] = None,
        temperature: float = 0.3,
        max_tokens: Optional[int] = None,
    ) -> LLMResponse:
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
            "HTTP-Referer": "https://dia.local",
            "X-Title": "DIA - DSA Intelligence Agent",
        }

        payload: Dict[str, Any] = {
            "model": self.model,
            "messages": [{"role": "user", "content": prompt}],
            "temperature": temperature,
        }

        if max_tokens:
            payload["max_tokens"] = max_tokens

        if schema:
            payload["response_format"] = {"type": "json_object"}
            prompt_with_schema = (
                f"{prompt}\n\n"
                f"Respond with valid JSON matching this schema: {json.dumps(schema)}"
            )
            payload["messages"] = [{"role": "user", "content": prompt_with_schema}]

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                resp = await client.post(OPENROUTER_API_BASE, headers=headers, json=payload)
        except httpx.TimeoutException as e:
            raise LLMError(
                f"OpenRouter request timed out after {self.timeout}s",
                provider="openrouter",
                retryable=True,
            ) from e
        except httpx.RequestError as e:
            raise LLMError(
                f"OpenRouter request failed: {str(e)}",
                provider="openrouter",
                retryable=True,
            ) from e

        if resp.status_code == 429:
            raise LLMError(
                "OpenRouter rate limit exceeded",
                provider="openrouter",
                status_code=429,
                retryable=True,
            )
        if resp.status_code >= 500:
            raise LLMError(
                f"OpenRouter server error: {resp.status_code}",
                provider="openrouter",
                status_code=resp.status_code,
                retryable=True,
            )
        if resp.status_code >= 400:
            raise LLMError(
                f"OpenRouter client error: {resp.status_code} {resp.text[:200]}",
                provider="openrouter",
                status_code=resp.status_code,
                retryable=False,
            )

        data = resp.json()

        try:
            content = data["choices"][0]["message"]["content"]
        except (KeyError, IndexError) as e:
            raise LLMError(
                f"Unexpected OpenRouter response format: {data}",
                provider="openrouter",
                retryable=False,
            ) from e

        usage = data.get("usage", {})
        return LLMResponse(
            content=content,
            model=data.get("model", self.model),
            provider="openrouter",
            input_tokens=usage.get("prompt_tokens"),
            output_tokens=usage.get("completion_tokens"),
            raw=data,
        )
