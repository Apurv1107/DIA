"""Consolidated 2-Stage DSA Intelligence Pipeline (70% fewer quota requests)."""

import json
import logging
import re
from typing import Any, Dict, List, Optional

from app.agents.json_utils import parse_agent_json
from app.agents.schemas import Stage1StrategyOutput, Stage2SynthesisOutput
from app.providers.base import LLMProvider
from app.providers.manager import ProviderManager
from app.services.context import OrchestrationContext

logger = logging.getLogger(__name__)

_PLACEHOLDER_PATTERNS = (
    re.compile(r"#\s*placeholder\b", re.IGNORECASE),
    re.compile(r"//\s*placeholder\b", re.IGNORECASE),
    re.compile(r"\btodo\b", re.IGNORECASE),
    re.compile(r"implement\s+here", re.IGNORECASE),
    re.compile(r"your\s+code\s+here", re.IGNORECASE),
    re.compile(r"omitted\s+for\s+brevity", re.IGNORECASE),
    re.compile(r"left\s+as\s+an\s+exercise", re.IGNORECASE),
    re.compile(r"raise\s+NotImplementedError", re.IGNORECASE),
    re.compile(r"\bunimplemented!\(", re.IGNORECASE),
    re.compile(r"\btodo!\(", re.IGNORECASE),
)

_DELEGATING_CALL_RE = re.compile(r"\b(?:solve_optimized|solve_brute|brute_force)\s*\(")


def clean_complexity_notation(raw: Optional[str]) -> str:
    """Convert raw LaTeX escapes in Big-O strings into clean plain readable text."""
    text = str(raw or "").strip()
    if not text:
        return ""
    replacements = (
        (r"\\log_?2\b", "log2"),
        (r"\\log\b", "log"),
        (r"\\cdot", "·"),
        (r"\\times", "×"),
        (r"\\alpha\b", "α"),
        (r"\\le\b", "<="),
        (r"\\ge\b", ">="),
        (r"\\sqrt", "sqrt"),
    )
    for pat, repl in replacements:
        text = re.sub(pat, repl, text)
    text = text.replace("$", "")
    text = re.sub(r"\s+", " ", text).strip()
    return text


def _non_comment_lines(code: str) -> List[str]:
    out: List[str] = []
    for raw_line in (code or "").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or line.startswith("//"):
            continue
        out.append(line)
    return out


def find_placeholder_issues(stage2: Stage2SynthesisOutput) -> List[str]:
    """Detect lazy placeholder comments, pass stubs, or delegating wrappers across code approaches."""
    issues: List[str] = []
    for idx, app in enumerate(stage2.approaches):
        stage = app.approach_type or f"approach_{idx}"
        lang_codes = [
            ("python", app.python_code),
            ("cpp", app.cpp_code),
            ("rust", app.rust_code),
        ]
        for lang, code in lang_codes:
            text = str(code or "").strip()
            if not text:
                if lang in ("python", "cpp"):
                    issues.append(f"{stage}.{lang}: empty implementation")
                continue
            for pat in _PLACEHOLDER_PATTERNS:
                if pat.search(text):
                    issues.append(f"{stage}.{lang}: contains placeholder/TODO marker")
                    break
            meaningful = _non_comment_lines(text)
            if stage in ("optimized", "optimal") and len(meaningful) <= 4:
                body_joined = "\n".join(meaningful)
                if _DELEGATING_CALL_RE.search(body_joined) or meaningful[-1] == "pass":
                    issues.append(f"{stage}.{lang}: lazy stub/delegation instead of full implementation")
    return issues


def _sanitize_stage2_notation(stage2: Stage2SynthesisOutput) -> Stage2SynthesisOutput:
    for app in stage2.approaches:
        app.time_complexity = clean_complexity_notation(app.time_complexity)
        app.space_complexity = clean_complexity_notation(app.space_complexity)
    stage2.complexity.time_complexity = clean_complexity_notation(stage2.complexity.time_complexity)
    stage2.complexity.space_complexity = clean_complexity_notation(stage2.complexity.space_complexity)
    return stage2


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
   - description, bottleneck (for optimal, explain why the asymptotic lower bound is reached, e.g. Ω(N log N) sorting/DSU/query bound — do NOT just write "Optimal bound reached"), mental_leap (for optimal, explain the pattern recognition cue / invariant to spot this technique in unseen problems — never repeat "Optimal bound reached")
   - algorithm_steps (list[str])
   - python_code (complete runnable Python 3), cpp_code (complete C++20), rust_code (complete idiomatic Rust) — NEVER emit `# Placeholder`, `// TODO`, `pass`, `NotImplementedError`, or delegate `solve_optimal` to `solve_optimized`!
   - time_complexity, space_complexity (use plain readable ASCII/Unicode like `O(N log^2 N)`, NEVER raw LaTeX escapes like `\\log` or `\\cdot`), correctness_notes, trade_offs
2. "complexity": overall optimal time_complexity, space_complexity (plain readable notation), bottlenecks list, constraint_compatibility verification, trade_offs, optimization_opportunities.
3. "explanation": algorithm_explanation, step_by_step list, concrete dry_run trace on an example input, correctness_reasoning, optimization_reasoning, real_world_applications list.

Return strictly valid JSON matching the schema only."""

        resp = await self.provider_manager.generate_with_fallback(
            prompt=prompt,
            schema=Stage2SynthesisOutput.model_json_schema(),
            temperature=0.2,
            max_tokens=8192,
            tier="heavy",
            provider_override=provider_override,
        )
        parsed = parse_agent_json(
            resp.content,
            Stage2SynthesisOutput,
            provider=resp.provider,
            agent_name="consolidated_synthesis",
        )
        total_in = resp.input_tokens or 0
        total_out = resp.output_tokens or 0

        issues = find_placeholder_issues(parsed)
        if issues:
            logger.warning(
                "Consolidated stage2 detected placeholder/stub implementations (%s); retrying once",
                "; ".join(issues[:4]),
            )
            correction_prompt = (
                f"{prompt}\n\n"
                f"CRITICAL REJECTION REASONS IN PREVIOUS DRAFT: {'; '.join(issues)}.\n"
                "Rewrite ALL approaches with complete, self-contained, executable implementations in python_code, cpp_code, and rust_code. "
                "Zero placeholder comments, zero TODOs, and zero delegation wrappers."
            )
            retry_resp = await self.provider_manager.generate_with_fallback(
                prompt=correction_prompt,
                schema=Stage2SynthesisOutput.model_json_schema(),
                temperature=0.15,
                max_tokens=8192,
                tier="heavy",
                provider_override=provider_override,
            )
            retry_parsed = parse_agent_json(
                retry_resp.content,
                Stage2SynthesisOutput,
                provider=retry_resp.provider,
                agent_name="consolidated_synthesis",
            )
            total_in += retry_resp.input_tokens or 0
            total_out += retry_resp.output_tokens or 0
            if len(find_placeholder_issues(retry_parsed)) < len(issues):
                parsed = retry_parsed
                resp = retry_resp

        parsed = _sanitize_stage2_notation(parsed)
        context.record_usage(
            agent_name="consolidated_synthesis",
            provider=resp.provider,
            model=resp.model,
            input_tokens=total_in,
            output_tokens=total_out,
        )
        return parsed
