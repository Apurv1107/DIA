"""Complexity Analyzer Agent.

Evaluates time complexity, space complexity, bottlenecks, constraint compatibility.
"""

import json
import logging
from typing import Any, Dict, Optional, List

from app.providers.manager import ProviderManager
from app.providers.base import LLMError
from app.agents.schemas import ComplexityAnalysisOutput
from app.services.context import OrchestrationContext

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are an expert DSA complexity analyzer. Given problem solutions and constraints,
analyze:

1. Time complexity for each approach (Big O notation with explanation)
2. Space complexity for each approach (Big O notation with explanation)
3. Performance bottlenecks
4. Whether the complexities fit within the problem constraints
5. Complexity trade-offs between approaches
6. Optimization opportunities

Return valid JSON matching the provided schema."""


class ComplexityAnalyzer:
    def __init__(self, provider_manager: ProviderManager):
        self.provider_manager = provider_manager

    async def analyze(
        self,
        analysis: dict,
        solutions: list,
        context: Optional[OrchestrationContext] = None,
    ) -> ComplexityAnalysisOutput:
        prompt = f"""Problem Analysis:
{analysis}

Solutions:
{solutions}

Analyze the complexity of each solution approach."""

        if context and context.hints:
            hint_parts = []
            if "bottlenecks" in context.hints:
                hint_parts.append(f"Known bottlenecks: {context.hints['bottlenecks']}")
            if "optimization_opportunities" in context.hints:
                hint_parts.append(f"Optimization opportunities: {context.hints['optimization_opportunities']}")
            if hint_parts:
                prompt += "\n\nAdditional context:\n" + "\n".join(hint_parts)

        schema = ComplexityAnalysisOutput.model_json_schema()

        response = await self.provider_manager.generate_with_fallback(
            prompt=f"{SYSTEM_PROMPT}\n\n{prompt}",
            schema=schema,
            temperature=0.3,
        )

        try:
            data = json.loads(response.content)
        except Exception as e:
            raise LLMError(
                f"Failed to parse complexity analyzer output as JSON: {response.content[:200]}",
                provider=response.provider,
                retryable=False,
            ) from e

        return ComplexityAnalysisOutput(**data)
