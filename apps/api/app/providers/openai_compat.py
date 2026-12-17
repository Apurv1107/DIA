"""OpenAI-compatible LLM Provider (Cerebras, Mistral, Self-Hosted Ollama/Tunnel, etc.)."""

import json
import logging
from typing import Any, Dict, Optional

import httpx

from app.providers.base import LLMError, LLMProvider, LLMResponse, parse_retry_after

logger = logging.getLogger(__name__)


class OpenAICompatibleProvider(LLMProvider):
    """Generic async chat/completions provider for any OpenAI-compatible API."""

    def __init__(
        self,
        api_key: str,
        model: str,
        base_url: str,
        provider_name: str = "openai-compat",
        timeout: int = 60,
        extra_headers: Optional[Dict[str, str]] = None,
    ):
        super().__init__(api_key=api_key, model=model, timeout=timeout)
        cleaned = base_url.strip().rstrip("/")
        if cleaned.endswith("/chat/completions"):
            self._endpoint = cleaned
        else:
            self._endpoint = f"{cleaned}/chat/completions"
        self._provider_name = provider_name
        self._extra_headers = dict(extra_headers or {})

    @property
    def name(self) -> str:
        return self._provider_name

    async def generate(
        self,
        prompt: str,
        schema: Optional[Dict[str, Any]] = None,
        temperature: float = 0.3,
        max_tokens: Optional[int] = None,
    ) -> LLMResponse:
        headers: Dict[str, str] = {
            "Content-Type": "application/json",
            **self._extra_headers,
        }
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"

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
            async with httpx.AsyncClient(timeout=self.timeout, follow_redirects=False) as client:
                resp = await client.post(self._endpoint, headers=headers, json=payload)
        except httpx.TimeoutException as e:
            raise LLMError(
                f"{self._provider_name} request timed out after {self.timeout}s",
                provider=self._provider_name,
                retryable=True,
            ) from e
        except httpx.RequestError as e:
            logger.warning("%s network error: %s", self._provider_name, e)
            raise LLMError(
                f"{self._provider_name} request failed due to network error",
                provider=self._provider_name,
                retryable=True,
            ) from e

        if resp.status_code == 429:
            raise LLMError(
                f"{self._provider_name} rate limit exceeded",
                provider=self._provider_name,
                status_code=429,
                retryable=True,
                retry_after_seconds=parse_retry_after(resp.headers),
            )
        if resp.status_code >= 500:
            logger.warning("%s server error (%s)", self._provider_name, resp.status_code)
            raise LLMError(
                f"{self._provider_name} server error: {resp.status_code}",
                provider=self._provider_name,
                status_code=resp.status_code,
                retryable=True,
            )
        if resp.status_code >= 400:
            logger.warning("%s client error (%s): %s", self._provider_name, resp.status_code, resp.text[:200])
            raise LLMError(
                f"{self._provider_name} API error (status {resp.status_code})",
                provider=self._provider_name,
                status_code=resp.status_code,
                retryable=False,
            )

        data = resp.json()
        try:
            content = data["choices"][0]["message"]["content"]
        except (KeyError, IndexError, TypeError) as e:
            raise LLMError(
                f"Unexpected {self._provider_name} response format",
                provider=self._provider_name,
                retryable=False,
            ) from e

        usage = data.get("usage", {}) or {}
        return LLMResponse(
            content=content,
            model=data.get("model", self.model),
            provider=self._provider_name,
            input_tokens=usage.get("prompt_tokens"),
            output_tokens=usage.get("completion_tokens"),
            raw=data,
        )
