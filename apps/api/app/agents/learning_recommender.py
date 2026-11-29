"""Learning Recommender Agent.

Uses persisted learning records to recommend related problems, weak patterns,
revision tasks, and next learning objectives.
"""

import json
import logging
from typing import Any, Dict, List, Optional

from app.providers.manager import ProviderManager
from app.agents.json_utils import parse_agent_json
from app.agents.schemas import LearningRecommendationOutput
from app.services.context import OrchestrationContext

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are a DSA learning recommender. Given a user's learning history and
the current problem, recommend:

1. Related problems: Problem titles or categories related to this one
2. Weak patterns: Patterns the user should review based on their history
3. Revision tasks: Specific tasks to help the user master this problem
4. Next learning objectives: What the user should learn next

Return valid JSON matching the provided schema."""


class LearningRecommender:
    def __init__(self, provider_manager: ProviderManager):
        self.provider_manager = provider_manager

    async def recommend(
        self,
        analysis: dict,
        learning_history: list | None = None,
        context: Optional[OrchestrationContext] = None,
    ) -> LearningRecommendationOutput:
        history = learning_history or []
        prompt = f"""Problem Analysis:
{analysis}

User Learning History:
{history}

Generate learning recommendations for this user."""

        if context and context.hints:
            hint_parts = []
            if "key_concepts" in context.hints:
                hint_parts.append(f"Related real-world concepts: {context.hints['key_concepts']}")
            if hint_parts:
                prompt += "\n\nAdditional context:\n" + "\n".join(hint_parts)

        schema = LearningRecommendationOutput.model_json_schema()

        response = await self.provider_manager.generate_with_fallback(
            prompt=f"{SYSTEM_PROMPT}\n\n{prompt}",
            schema=schema,
            temperature=0.3,
        )
        if context:
            context.record_usage(
                "learning_recommender",
                response.provider,
                response.model,
                response.input_tokens,
                response.output_tokens,
            )

        return parse_agent_json(response.content, LearningRecommendationOutput, response.provider, "learning_recommender")
