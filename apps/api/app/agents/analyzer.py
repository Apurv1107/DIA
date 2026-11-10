"""Problem Analyzer Agent.

Understands problem statement, constraints, input/output, edge cases, requirements.
"""

import logging
from typing import Any, Dict, Optional

from app.providers.manager import ProviderManager
from app.providers.base import LLMError
from app.agents.schemas import ProblemAnalysisOutput
from app.services.context import OrchestrationContext

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are an expert DSA problem analyzer. Given a competitive programming problem statement,
analyze it thoroughly and extract:

1. Objective: What is the problem asking to solve?
2. Inputs: What inputs are provided and in what format?
3. Outputs: What output is expected and in what format?
4. Constraints: What are the key constraints (time, space, input size, value ranges)?
5. Edge cases: What edge cases should be considered?
6. Observations: Any important observations or patterns in the problem?
7. Difficulty assessment: easy, medium, or hard

Return valid JSON matching the provided schema. Be precise and concise."""


class ProblemAnalyzer:
    def __init__(self, provider_manager: ProviderManager):
        self.provider_manager = provider_manager

    async def analyze(
        self,
        problem_title: str,
        problem_description: str,
        constraints: list,
        examples: list,
        platform: str | None = None,
        context: Optional[OrchestrationContext] = None,
    ) -> ProblemAnalysisOutput:
        prompt = f"""Problem Title: {problem_title}
Platform: {platform or "Unknown"}
Description: {problem_description}

Constraints: {constraints}

Examples: {examples}

Analyze this problem and extract all required fields."""

        # Incorporate hints from context if available
        if context and context.hints:
            hint_parts = []
            if "focus_areas" in context.hints:
                hint_parts.append(f"Focus areas: {context.hints['focus_areas']}")
            if "difficulty_hint" in context.hints:
                hint_parts.append(f"Expected difficulty: {context.hints['difficulty_hint']}")
            if hint_parts:
                prompt += "\n\nAdditional context:\n" + "\n".join(hint_parts)

        schema = ProblemAnalysisOutput.model_json_schema()

        response = await self.provider_manager.generate_with_fallback(
            prompt=f"{SYSTEM_PROMPT}\n\n{prompt}",
            schema=schema,
            temperature=0.3,
        )

        try:
            import json as _json
            data = _json.loads(response.content)
        except Exception as e:
            raise LLMError(
                f"Failed to parse analyzer output as JSON: {response.content[:200]}",
                provider=response.provider,
                retryable=False,
            ) from e

        return ProblemAnalysisOutput(**data)
