"""Robust JSON extraction and Pydantic schema validation for LLM agent outputs."""

import json
import re
from typing import Type, TypeVar
from pydantic import BaseModel, ValidationError
from app.providers.base import LLMError

T = TypeVar("T", bound=BaseModel)


def strip_llm_wrappers(raw_text: str) -> str:
    """Strip <think>...</think> blocks and markdown code fences from LLM output."""
    if not raw_text:
        return ""
    cleaned = re.sub(r"<think>.*?</think>", "", raw_text, flags=re.DOTALL | re.IGNORECASE)
    cleaned = cleaned.strip()

    # Remove ```json ... ``` or ``` ... ``` fences
    fence_match = re.search(r"```(?:json)?\s*(.*?)\s*```", cleaned, flags=re.DOTALL | re.IGNORECASE)
    if fence_match:
        cleaned = fence_match.group(1).strip()

    # Extract outermost JSON object if surrounded by extra prose
    first_brace = cleaned.find("{")
    last_brace = cleaned.rfind("}")
    if first_brace != -1 and last_brace != -1 and last_brace > first_brace:
        cleaned = cleaned[first_brace : last_brace + 1]

    return cleaned.strip()


def parse_agent_json(raw_content: str, schema_cls: Type[T], provider: str, agent_name: str = "agent") -> T:
    """Parse raw LLM text into a validated Pydantic model instance."""
    cleaned = strip_llm_wrappers(raw_content)
    try:
        data = json.loads(cleaned)
    except Exception as e:
        raise LLMError(
            f"Failed to parse {agent_name} output as JSON: {raw_content[:200]}",
            provider=provider,
            retryable=True,
        ) from e

    try:
        return schema_cls.model_validate(data)
    except ValidationError as e:
        raise LLMError(
            f"{agent_name} output failed schema validation: {e.errors()[:2]}",
            provider=provider,
            retryable=True,
        ) from e
