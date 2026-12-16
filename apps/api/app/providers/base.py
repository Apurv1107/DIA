"""LLM Provider Abstraction — Base Interface.

Each provider must support:
- Model identification
- Text generation
- Structured output where supported
- Error normalization
- Timeout handling
- Usage metadata where available

Providers are interchangeable. The manager handles fallback.
"""

from abc import ABC, abstractmethod
from typing import Any, Dict, Optional
from pydantic import BaseModel


class LLMResponse(BaseModel):
    """Normalized response from any LLM provider."""
    content: str
    model: str
    provider: str
    input_tokens: Optional[int] = None
    output_tokens: Optional[int] = None
    raw: Optional[Dict[str, Any]] = None


class LLMError(Exception):
    """Normalized LLM provider error."""
    def __init__(
        self,
        message: str,
        provider: str,
        status_code: Optional[int] = None,
        retryable: bool = False,
        retry_after_seconds: Optional[float] = None,
    ):
        super().__init__(message)
        self.provider = provider
        self.status_code = status_code
        self.retryable = retryable
        self.retry_after_seconds = retry_after_seconds


def parse_retry_after(headers: Any) -> Optional[float]:
    """Extract numeric Retry-After delay (seconds) from HTTP response headers."""
    if not headers:
        return None
    raw = headers.get("retry-after") or headers.get("Retry-After")
    if not raw:
        return None
    try:
        val = float(str(raw).strip())
        if val > 0:
            return min(val, 600.0)
    except (TypeError, ValueError):
        return None
    return None


class LLMProvider(ABC):
    """Abstract base class for LLM providers."""

    def __init__(self, api_key: str, model: str, timeout: int = 60):
        self.api_key = api_key
        self.model = model
        self.timeout = timeout

    @property
    @abstractmethod
    def name(self) -> str:
        """Human-readable provider name."""
        ...

    @abstractmethod
    async def generate(
        self,
        prompt: str,
        schema: Optional[Dict[str, Any]] = None,
        temperature: float = 0.3,
        max_tokens: Optional[int] = None,
    ) -> LLMResponse:
        """Generate text from the LLM.

        Args:
            prompt: The prompt to send.
            schema: Optional JSON schema for structured output validation.
            temperature: Sampling temperature (0 = deterministic).
            max_tokens: Maximum tokens in the response.

        Returns:
            Normalized LLMResponse.

        Raises:
            LLMError: On provider errors.
        """
        ...
