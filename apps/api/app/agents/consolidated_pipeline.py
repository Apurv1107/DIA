"""Consolidated 2-Stage DSA Intelligence Pipeline (70% fewer quota requests)."""

import json
import logging
from typing import Any, Dict, List, Optional

from app.agents.json_utils import parse_agent_json
from app.agents.schemas import Stage1StrategyOutput, Stage2SynthesisOutput
from app.providers.base import LLMProvider
from app.providers.manager import ProviderManager
from app.services.context import OrchestrationContext

logger = logging.getLogger(__name__)


class ConsolidatedPipeline:
    """Runs the 6-aspect DSA reasoning pipeline in 2 structured LLM calls."""

    def __init__(self, provider_manager: ProviderManager):
        self.provider_manager = provider_manager

    async def run_stage1_strategy(
        self,
        problem_title: str,
        problem_description: str,
        constraints: List[Any],
        examples: List[Any],
        platform: Optional[str],
        learning_history: List[Dict[str, Any]],
        context: OrchestrationContext,
        provider_override: Optional[LLMProvider] = None,
        tags: Optional[List[str]] = None,
    ) -> Stage1StrategyOutput:
        """Stage 1: Problem Breakdown + Pattern Detection + Learning Recommendations."""
        constraints_txt = "\n".join(f"- {c}" for c in (constraints or [])[:12]) or "None specified"
        examples_txt = json.dumps((examples or [])[:3], ensure_ascii=False)
        history_txt = json.dumps((learning_history or [])[-8:], ensure_ascii=False)
        tags_txt = ", ".join(str(t) for t in (tags or []) if t) or "None specified"

        prompt = f"""You are DIA, a Principal DSA Coach & Interview Architect.
Analyze the problem below and return ONE valid JSON object matching the target schema.

Problem: {problem_title} ({platform or 'general'})
Verified Topic Tags: {tags_txt}
Statement:
{problem_description[:4500]}

Constraints:
{constraints_txt}

Examples:
{examples_txt}

Learner recent history:
{history_txt}

Requirements:
1. "problem_analysis": concise objective, input/output specs, constraints list, non-trivial edge_cases, key observations, difficulty_assessment ("easy" | "medium" | "hard"). Respect all Verified Topic Tags (e.g. if tagged with graphs, dsu, or trees, reason in terms of graphs/DSU/trees and do NOT invent an unrelated 1D array problem if the statement only lists metadata).
2. "pattern_detection": exact primary_pattern (e.g. "Two Pointers", "Sliding Window", "Binary Search", "Dynamic Programming", "Hash Map", "Heap", "Graph Traversal", "Monotonic Stack", "Union Find", "Greedy", "Backtracking"), secondary_patterns, candidate_algorithms, data_structures, confidence_score (0.0-1.0), concise reasoning.
3. "recommendations": 3 related_problems, weak_patterns from history if relevant, revision_tasks, and next_objectives.

Return strictly valid JSON only (no markdown fences, no commentary)."""

        resp = await self.provider_manager.generate_with_fallback(
            prompt=prompt,
            schema=Stage1StrategyOutput.model_json_schema(),
            temperature=0.25,
            tier="heavy",
            provider_override=provider_override,
        )
        parsed = parse_agent_json(
            resp.content,
            Stage1StrategyOutput,
            provider=resp.provider,
            agent_name="consolidated_strategy",
        )
        context.record_usage(
            agent_name="consolidated_strategy",
            provider=resp.provider,
            model=resp.model,
            input_tokens=resp.input_tokens,
            output_tokens=resp.output_tokens,
        )
        return parsed

    async def run_stage2_synthesis(
        self,
        problem_title: str,
        problem_description: str,
        stage1: Stage1StrategyOutput,
        context: OrchestrationContext,
        provider_override: Optional[LLMProvider] = None,
    ) -> Stage2SynthesisOutput:
        """Stage 2: 3-Stage Code (Python/C++/Rust) + Complexity + Step-by-Step Explanation."""
        strategy_summary = json.dumps(
            {
                "objective": stage1.problem_analysis.objective,
                "constraints": stage1.problem_analysis.constraints[:8],
                "edge_cases": stage1.problem_analysis.edge_cases[:6],
                "primary_pattern": stage1.pattern_detection.primary_pattern,
                "candidate_algorithms": stage1.pattern_detection.candidate_algorithms[:4],
                "data_structures": stage1.pattern_detection.data_structures[:4],
            },
            ensure_ascii=False,
        )

        prompt = f"""You are DIA, a Principal Competitive Programmer & Systems Engineer.
Synthesize the complete 3-stage solution progression, complexity proof, and dry-run explanation for:
Problem: {problem_title}
Statement excerpt: {problem_description[:2500]}
Identified strategy: {strategy_summary}

Requirements:
1. "approaches": MUST contain 3 objects with approach_type strictly in ["brute_force", "optimized", "optimal"] (if only 2 meaningfully differ, include optimized as an intermediate step or refinement).
   Each approach MUST provide:
   - description, bottleneck, mental_leap (Socratic nudge toward next stage; "Optimal bound reached" for optimal)
   - algorithm_steps (list[str])
   - python_code (clean runnable Python 3), cpp_code (clean C++20), rust_code (clean idiomatic Rust)
   - time_complexity, space_complexity, correctness_notes, trade_offs
2. "complexity": overall optimal time_complexity, space_complexity, bottlenecks list, constraint_compatibility verification, trade_offs, optimization_opportunities.
3. "explanation": algorithm_explanation, step_by_step list, concrete dry_run trace on an example input, correctness_reasoning, optimization_reasoning, real_world_applications list.

Return strictly valid JSON matching the schema only."""

        resp = await self.provider_manager.generate_with_fallback(
            prompt=prompt,
            schema=Stage2SynthesisOutput.model_json_schema(),
            temperature=0.2,
            tier="heavy",
            provider_override=provider_override,
        )
        parsed = parse_agent_json(
            resp.content,
            Stage2SynthesisOutput,
            provider=resp.provider,
            agent_name="consolidated_synthesis",
        )
        context.record_usage(
            agent_name="consolidated_synthesis",
            provider=resp.provider,
            model=resp.model,
            input_tokens=resp.input_tokens,
            output_tokens=resp.output_tokens,
        )
        return parsed
