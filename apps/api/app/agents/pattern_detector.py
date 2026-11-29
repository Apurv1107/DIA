"""Pattern Detector Agent.

Identifies primary DSA pattern, secondary patterns, candidate algorithms, relevant data structures.
"""

import json
import logging
from typing import Any, Dict, Optional

from app.providers.manager import ProviderManager
from app.agents.json_utils import parse_agent_json
from app.agents.schemas import PatternDetectionOutput
from app.services.context import OrchestrationContext

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are an expert DSA pattern detector. Given a problem analysis, identify:

1. Primary DSA pattern (e.g., Sliding Window, Two Pointers, Binary Search, Dynamic Programming, Graph Traversal, Greedy, Backtracking, Union Find)
2. Secondary patterns (if any)
3. Candidate algorithms
4. Relevant data structures
5. Confidence score (0.0 to 1.0) in your pattern identification
6. Reasoning for your pattern selection

Return valid JSON matching the provided schema."""


class PatternDetector:
    def __init__(self, provider_manager: ProviderManager):
        self.provider_manager = provider_manager

    async def detect(
        self,
        analysis: dict,
        context: Optional[OrchestrationContext] = None,
    ) -> PatternDetectionOutput:
        prompt = f"""Problem Analysis:
{analysis}

Identify the DSA patterns, algorithms, and data structures for this problem."""

        # Incorporate hints from context
        if context and context.hints:
            hint_parts = []
            if "focus_areas" in context.hints:
                hint_parts.append(f"Problem observations: {context.hints['focus_areas']}")
            if "difficulty_hint" in context.hints:
                hint_parts.append(f"Assessed difficulty: {context.hints['difficulty_hint']}")
            if hint_parts:
                prompt += "\n\nAdditional context from Problem Analyzer:\n" + "\n".join(hint_parts)

        schema = PatternDetectionOutput.model_json_schema()

        response = await self.provider_manager.generate_with_fallback(
            prompt=f"{SYSTEM_PROMPT}\n\n{prompt}",
            schema=schema,
            temperature=0.3,
        )
        if context:
            context.record_usage(
                "pattern_detector",
                response.provider,
                response.model,
                response.input_tokens,
                response.output_tokens,
            )

        return parse_agent_json(response.content, PatternDetectionOutput, response.provider, "pattern_detector")
