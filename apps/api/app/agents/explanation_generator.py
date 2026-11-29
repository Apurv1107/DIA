"""Explanation Generator Agent.

Produces algorithm explanation, step-by-step dry run, correctness reasoning,
optimization reasoning, real-world applications.
"""

import json
import logging
from typing import Any, Dict, Optional, List

from app.providers.manager import ProviderManager
from app.agents.json_utils import parse_agent_json
from app.agents.schemas import ExplanationOutput
from app.services.context import OrchestrationContext

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are an expert DSA explanation generator. Given a problem and its solutions,
produce:

1. Algorithm explanation: Plain-language explanation of how the algorithm works
2. Step-by-step walkthrough: Numbered steps through the algorithm
3. Dry run: Walk through with a concrete example input, showing state at each step
4. Correctness reasoning: Formal argument why the algorithm produces correct results
5. Optimization reasoning: Why optimizations improve performance over brute force
6. Real-world applications: Where this algorithm/pattern is used in production engineering

Return valid JSON matching the provided schema."""


class ExplanationGenerator:
    def __init__(self, provider_manager: ProviderManager):
        self.provider_manager = provider_manager

    async def generate(
        self,
        analysis: dict,
        solutions: list,
        complexity: dict,
        context: Optional[OrchestrationContext] = None,
    ) -> ExplanationOutput:
        prompt = f"""Problem Analysis:
{analysis}

Solutions:
{solutions}

Complexity Analysis:
{complexity}

Generate a comprehensive explanation for this problem."""

        if context and context.hints:
            hint_parts = []
            if "key_concepts" in context.hints:
                hint_parts.append(f"Real-world context: {context.hints['key_concepts']}")
            if hint_parts:
                prompt += "\n\nAdditional context:\n" + "\n".join(hint_parts)

        schema = ExplanationOutput.model_json_schema()

        response = await self.provider_manager.generate_with_fallback(
            prompt=f"{SYSTEM_PROMPT}\n\n{prompt}",
            schema=schema,
            temperature=0.3,
        )
        if context:
            context.record_usage(
                "explanation_generator",
                response.provider,
                response.model,
                response.input_tokens,
                response.output_tokens,
            )

        return parse_agent_json(response.content, ExplanationOutput, response.provider, "explanation_generator")
