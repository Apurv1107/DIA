"""Groq Provider — Primary free-tier inference provider."""

import json
import logging
from typing import Any, Dict, Optional

import httpx

from app.providers.base import LLMProvider, LLMResponse, LLMError, parse_retry_after

logger = logging.getLogger(__name__)

GROQ_API_BASE = "https://api.groq.com/openai/v1/chat/completions"


class GroqProvider(LLMProvider):
    """Groq API provider using the OpenAI-compatible chat completions endpoint."""

    @property
    def name(self) -> str:
        return "groq"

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
        }

        payload: Dict[str, Any] = {
            "model": self.model,
            "messages": [{"role": "user", "content": prompt}],
            "temperature": temperature,
        }

        if max_tokens:
            payload["max_tokens"] = max_tokens

        # Structured output via JSON mode (Groq supports response_format)
        if schema:
            payload["response_format"] = {"type": "json_object"}
            # Append schema instruction to prompt
            prompt_with_schema = (
                f"{prompt}\n\n"
                f"Respond with valid JSON matching this schema: {json.dumps(schema)}"
            )
            payload["messages"] = [{"role": "user", "content": prompt_with_schema}]

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                resp = await client.post(GROQ_API_BASE, headers=headers, json=payload)
        except httpx.TimeoutException as e:
            raise LLMError(
                f"Groq request timed out after {self.timeout}s",
                provider="groq",
                retryable=True,
            ) from e
        except httpx.RequestError as e:
            logger.warning("Groq network error: %s", e)
            raise LLMError(
                "Groq request failed due to network error",
                provider="groq",
                retryable=True,
            ) from e

        if resp.status_code == 429:
            raise LLMError(
                "Groq rate limit exceeded",
                provider="groq",
                status_code=429,
                retryable=True,
                retry_after_seconds=parse_retry_after(resp.headers),
            )
        if resp.status_code >= 500:
            logger.warning("Groq server error (%s)", resp.status_code)
            raise LLMError(
                f"Groq server error: {resp.status_code}",
                provider="groq",
                status_code=resp.status_code,
                retryable=True,
            )
        if resp.status_code >= 400:
            logger.warning("Groq client error (%s): %s", resp.status_code, resp.text[:200])
            raise LLMError(
                f"Groq API error (status {resp.status_code})",
                provider="groq",
                status_code=resp.status_code,
                retryable=False,
            )

        data = resp.json()

        try:
            content = data["choices"][0]["message"]["content"]
        except (KeyError, IndexError) as e:
            raise LLMError(
                "Unexpected Groq response format",
                provider="groq",
                retryable=False,
            ) from e

        usage = data.get("usage", {})
        return LLMResponse(
            content=content,
            model=data.get("model", self.model),
            provider="groq",
            input_tokens=usage.get("prompt_tokens"),
            output_tokens=usage.get("completion_tokens"),
            raw=data,
        )
