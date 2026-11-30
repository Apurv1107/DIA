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

SYSTEM_PROMPT = """You are an expert DSA coach teaching a student HOW TO BECOME AN OPTIMAL THINKER.
Given a problem analysis and pattern detection, generate the 3-stage thinking progression:

1. Brute Force (`brute_force`): The most natural first idea that works, showing clearly what repeated work slows it down.
2. Better / Optimized (`optimized`): The intermediate upgrade (e.g., sorting, memoization, precomputation, or trading space for time).
3. Optimal (`optimal`): The best known approach exploiting the core problem invariant.

For each approach, provide:
- `approach_type`: `brute_force`, `optimized`, or `optimal`
- `description`: Clear, friendly explanation of the idea
- `bottleneck`: Specifically what redundant work or memory overhead limits this stage (for `optimal`, state why we hit the theoretical/practical sweet spot)
- `mental_leap`: How an optimal thinker spots the upgrade from here (the exact 'aha' question or invariant clue!)
- `algorithm_steps`: Step-by-step algorithm
- `python_code`: Clean Python implementation
- `cpp_code`: Clean C++ implementation
- `rust_code`: Clean idiomatic Rust implementation
- `time_complexity` & `space_complexity` (Big O)
- `correctness_notes` & `trade_offs`

IMPORTANT: Always output all 3 stages (`brute_force`, `optimized`, `optimal`) with working `python_code`, `cpp_code`, and `rust_code` implementations so the learner can inspect and compare each progressive step cleanly.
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
