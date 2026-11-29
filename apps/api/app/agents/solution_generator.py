"""Solution Generator Agent.

Generates brute-force, optimized, and optimal approaches with Python and C++ implementations.
"""

import json
import logging
from typing import Any, Dict, Optional, List

from app.providers.manager import ProviderManager
from app.agents.json_utils import parse_agent_json
from app.agents.schemas import SolutionGenerationOutput
from app.services.context import OrchestrationContext

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are an expert DSA solution generator. Given a problem analysis and pattern detection,
generate progressively optimized solutions:

1. Brute Force: The simplest logical solution, even if inefficient
2. Optimized: Improved approach using better data structures or algorithms
3. Optimal: The best known practical approach (where meaningfully different from optimized)

For each approach, provide:
- Approach type: brute_force, optimized, or optimal
- High-level description
- Step-by-step algorithm
- Python implementation
- C++ implementation
- Time complexity (Big O)
- Space complexity (Big O)
- Correctness notes
- Trade-offs compared to other approaches

Not every problem has three meaningfully distinct approaches. Do not invent artificial optimizations.
Return valid JSON matching the provided schema."""


class SolutionGenerator:
    def __init__(self, provider_manager: ProviderManager):
        self.provider_manager = provider_manager

    async def generate(
        self,
        analysis: dict,
        pattern_detection: dict,
        context: Optional[OrchestrationContext] = None,
    ) -> SolutionGenerationOutput:
        prompt = f"""Problem Analysis:
{analysis}

Pattern Detection:
{pattern_detection}

Generate solution approaches for this problem."""

        # Incorporate hints from context
        if context and context.hints:
            hint_parts = []
            if "primary_pattern" in context.hints:
                hint_parts.append(f"Primary pattern: {context.hints['primary_pattern']}")
            if "secondary_patterns" in context.hints:
                hint_parts.append(f"Secondary patterns: {context.hints['secondary_patterns']}")
            if "candidate_algorithms" in context.hints:
                hint_parts.append(f"Candidate algorithms: {context.hints['candidate_algorithms']}")
            if "data_structures" in context.hints:
                hint_parts.append(f"Data structures: {context.hints['data_structures']}")
            if hint_parts:
                prompt += "\n\nAdditional context from Pattern Detector:\n" + "\n".join(hint_parts)

        schema = SolutionGenerationOutput.model_json_schema()

        response = await self.provider_manager.generate_with_fallback(
            prompt=f"{SYSTEM_PROMPT}\n\n{prompt}",
            schema=schema,
            temperature=0.3,
        )
        if context:
            context.record_usage(
                "solution_generator",
                response.provider,
                response.model,
                response.input_tokens,
                response.output_tokens,
            )

        return parse_agent_json(response.content, SolutionGenerationOutput, response.provider, "solution_generator")
