"""AI Agent Orchestration Service with Multi-Agent Collaboration, Caching & Full Persistence.

Coordinates the six logical agents:
1. Problem Analyzer
2. Pattern Detector (with confidence feedback loop)
3. Solution Generator (Brute Force, Optimized, Optimal in Python + C++)
4. Complexity Analyzer (parallelized with Learning Recommender)
5. Explanation Generator (step-by-step, dry run, real-world engineering)
6. Learning Recommender (parallelized with Complexity Analyzer)

All outputs, token telemetry, patterns, and solutions are persisted to PostgreSQL
and cached by (problem_id, user_id, prompt_version="v2") unless force_refresh=True.
"""

import asyncio
import hashlib
import logging
import re
from datetime import datetime, timezone
from typing import Any, Dict, Optional, List, Tuple
from uuid import UUID

from sqlalchemy.orm import Session

from app.database.session import SessionLocal
from app.ingestion.platform_detector import detect_platform
from app.models import (
    Problem,
    ProblemAnalysis,
    Solution,
    AgentRun,
    Pattern,
    ProblemPattern,
    LearningRecord,
    CanonicalAnalysis,
)
from app.providers.base import LLMError, LLMProvider
from app.providers.manager import ProviderManager
from app.agents.analyzer import ProblemAnalyzer
from app.agents.pattern_detector import PatternDetector
from app.agents.solution_generator import SolutionGenerator
from app.agents.complexity_analyzer import ComplexityAnalyzer
from app.agents.explanation_generator import ExplanationGenerator
from app.agents.learning_recommender import LearningRecommender
from app.agents.visual_trace_generator import VisualTraceGenerator
from app.agents.audio_explainer import AudioExplainerGenerator
from app.agents.consolidated_pipeline import ConsolidatedPipeline
from app.agents.schemas import (
    ProblemAnalysisOutput,
    PatternDetectionOutput,
    SolutionGenerationOutput,
    ComplexityAnalysisOutput,
    ExplanationOutput,
    LearningRecommendationOutput,
    Stage1StrategyOutput,
    Stage2SynthesisOutput,
)
from app.services.context import OrchestrationContext

logger = logging.getLogger(__name__)

PROMPT_VERSION = "v2"


class AgentRunStatus:
    STARTED = "started"
    COMPLETED = "completed"
    FAILED = "failed"
    SKIPPED = "skipped"


class OrchestrationService:
    """Orchestrates the DSA analysis pipeline with consolidated 2-stage calls & global caching."""

    MIN_PATTERN_CONFIDENCE = 0.5
    MAX_RETRIES = 1

    def __init__(self, provider_manager: ProviderManager):
        self.provider_manager = provider_manager
        self.analyzer = ProblemAnalyzer(provider_manager)
        self.pattern_detector = PatternDetector(provider_manager)
        self.solution_generator = SolutionGenerator(provider_manager)
        self.complexity_analyzer = ComplexityAnalyzer(provider_manager)
        self.explanation_generator = ExplanationGenerator(provider_manager)
        self.learning_recommender = LearningRecommender(provider_manager)
        self.consolidated = ConsolidatedPipeline(provider_manager)
        self.visual_trace_generator = VisualTraceGenerator(provider_manager)
        self.audio_explainer_generator = AudioExplainerGenerator(provider_manager)
        self._problem_locks: Dict[UUID, asyncio.Lock] = {}

    def _get_lock(self, problem_id: UUID) -> asyncio.Lock:
        lock = self._problem_locks.get(problem_id)
        if lock is None:
            lock = asyncio.Lock()
            self._problem_locks[problem_id] = lock
        return lock

    def _create_agent_run(
        self,
        db: Session,
        user_id: UUID,
        provider: str,
        model: str,
        task_type: str,
        problem_id: Optional[UUID] = None,
    ) -> AgentRun:
        run = AgentRun(
            user_id=user_id,
            problem_id=problem_id,
            provider=provider,
            model=model,
            task_type=task_type,
            status=AgentRunStatus.STARTED,
        )
        db.add(run)
        db.commit()
        db.refresh(run)
        return run

    def _complete_agent_run(
        self,
        db: Session,
        run: AgentRun,
        status: str = AgentRunStatus.COMPLETED,
        provider: Optional[str] = None,
        model: Optional[str] = None,
        input_tokens: Optional[int] = None,
        output_tokens: Optional[int] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ):
        run.status = status
        if provider:
            run.provider = provider
        if model:
            run.model = model
        run.input_tokens = input_tokens
        run.output_tokens = output_tokens
        run.execution_metadata = metadata or {}
        db.commit()

    async def _execute_with_retries(
        self,
        agent_func,
        agent_name: str,
        context: OrchestrationContext,
        max_retries: int = MAX_RETRIES,
        confidence_field: Optional[str] = None,
        min_confidence: float = 0.0,
    ):
        """Execute an async agent call with confidence feedback and error retry."""
        last_error = None
        for attempt in range(max_retries + 1):
            try:
                output = await agent_func(context)
                if confidence_field and min_confidence > 0:
                    conf = getattr(output, confidence_field, 1.0)
                    if conf is not None and conf < min_confidence and attempt < max_retries:
                        context.hints[f"{agent_name}_retry"] = {
                            "attempt": attempt + 1,
                            "confidence": conf,
                            "suggestion": f"Low confidence ({conf:.2f}), refine analysis with more detail.",
                        }
                        logger.warning(
                            "%s confidence %.2f below threshold %.2f, retrying (%d/%d)",
                            agent_name,
                            conf,
                            min_confidence,
                            attempt + 1,
                            max_retries,
                        )
                        context.retry_count[agent_name] = attempt + 1
                        continue
                return output
            except LLMError as e:
                if e.status_code == 429:
                    # ProviderManager already rotated every available non-cooling slot
                    raise
                last_error = e
                if attempt < max_retries:
                    logger.warning("%s failed (attempt %d/%d): %s", agent_name, attempt + 1, max_retries, e)
                    context.hints[f"{agent_name}_error"] = str(e)
                    context.retry_count[agent_name] = attempt + 1
                    continue
                break
            except Exception as e:
                last_error = e
                if attempt < max_retries:
                    logger.warning("%s failed (attempt %d/%d): %s", agent_name, attempt + 1, max_retries, e)
                    context.hints[f"{agent_name}_error"] = str(e)
                    context.retry_count[agent_name] = attempt + 1
                    continue
                break

        raise last_error or RuntimeError(f"{agent_name} failed after {max_retries} retries")

    async def _run_with_feedback(
        self,
        db: Session,
        user_id: UUID,
        provider_name: str,
        model_name: str,
        task_type: str,
        problem_id: Optional[UUID],
        agent_func,
        agent_name: str,
        context: OrchestrationContext,
        max_retries: int = MAX_RETRIES,
        confidence_field: Optional[str] = None,
        min_confidence: float = 0.0,
    ):
        """Run an agent with DB AgentRun telemetry and feedback retries."""
        run = self._create_agent_run(db, user_id, provider_name, model_name, task_type, problem_id)
        try:
            output = await self._execute_with_retries(
                agent_func=agent_func,
                agent_name=agent_name,
                context=context,
                max_retries=max_retries,
                confidence_field=confidence_field,
                min_confidence=min_confidence,
            )
            usage = context.usage_by_agent.get(agent_name, {})
            self._complete_agent_run(
                db,
                run,
                status=AgentRunStatus.COMPLETED,
                provider=usage.get("provider"),
                model=usage.get("model"),
                input_tokens=usage.get("input_tokens"),
                output_tokens=usage.get("output_tokens"),
                metadata={"retries": context.retry_count.get(agent_name, 0)},
            )
            return output
        except Exception as e:
            usage = context.usage_by_agent.get(agent_name, {})
            self._complete_agent_run(
                db,
                run,
                status=AgentRunStatus.FAILED,
                provider=usage.get("provider"),
                model=usage.get("model"),
                input_tokens=usage.get("input_tokens"),
                output_tokens=usage.get("output_tokens"),
                metadata={"error": str(e)},
            )
            raise

    @staticmethod
    def _serialize_solutions(db_solutions: List[Solution]) -> List[Dict[str, Any]]:
        return [
            {
                "id": str(s.id),
                "problem_id": str(s.problem_id),
                "approach_type": s.approach_type,
                "language": s.language,
                "source_code": s.source_code,
                "explanation": s.explanation,
                "time_complexity": s.time_complexity,
                "space_complexity": s.space_complexity,
                "correctness_notes": s.correctness_notes,
                "is_ai_generated": s.is_ai_generated,
                "created_at": s.created_at.isoformat() if s.created_at else None,
            }
            for s in db_solutions
        ]

    @staticmethod
    def _compute_canonical_key(
        problem: Problem,
        prompt_version: str = PROMPT_VERSION,
    ) -> Tuple[str, Optional[str], Optional[str]]:
        """Derive shared global cache key from canonical platform identifier or normalized text hash."""
        if problem.problem_url:
            info = detect_platform(problem.problem_url)
            if info.platform != "unknown" and info.problem_identifier:
                ident = info.problem_identifier.strip().lower()[:80]
                return f"{info.platform}:{ident}:{prompt_version}", info.platform, ident

        title_norm = re.sub(r"\s+", " ", (problem.title or "").strip().lower())
        desc_norm = re.sub(r"\s+", " ", (problem.description or "").strip().lower())
        digest = hashlib.sha256(f"{title_norm}\n{desc_norm}".encode("utf-8")).hexdigest()[:32]
        plat = (problem.platform or "").strip().lower()[:64] or None
        return f"hash:{digest}:{prompt_version}", plat, None

    @staticmethod
    def _upsert_problem_patterns(
        db: Session,
        problem_id: UUID,
        pattern_detection: Dict[str, Any],
    ) -> None:
        raw_names = [pattern_detection.get("primary_pattern", "")] + list(
            pattern_detection.get("secondary_patterns") or []
        )
        primary_conf = float(pattern_detection.get("confidence_score") or 0.8)
        reasoning = str(pattern_detection.get("reasoning") or "")
        seen_lower = set()
        for idx, pname in enumerate(raw_names):
            clean_name = str(pname or "").strip()
            if not clean_name or clean_name.lower() in seen_lower:
                continue
            seen_lower.add(clean_name.lower())

            pattern = db.query(Pattern).filter(Pattern.name.ilike(clean_name)).first()
            if not pattern:
                pattern = Pattern(
                    name=clean_name,
                    description="",
                    category="",
                    prerequisites=[],
                )
                db.add(pattern)
                db.flush()

            confidence = primary_conf if idx == 0 else 0.5
            existing_assoc = (
                db.query(ProblemPattern)
                .filter(
                    ProblemPattern.problem_id == problem_id,
                    ProblemPattern.pattern_id == pattern.id,
                )
                .first()
            )
            if existing_assoc:
                existing_assoc.confidence_score = confidence
                existing_assoc.reasoning = reasoning
            else:
                db.add(
                    ProblemPattern(
                        problem_id=problem_id,
                        pattern_id=pattern.id,
                        confidence_score=confidence,
                        reasoning=reasoning,
                    )
                )

    def _replace_ai_solutions(
        self,
        db: Session,
        problem_id: UUID,
        user_id: UUID,
        approaches: List[Dict[str, Any]],
    ) -> List[Dict[str, Any]]:
        """Replace prior AI solutions for (problem_id, user_id) from structured approach dicts."""
        db.query(Solution).filter(
            Solution.problem_id == problem_id,
            Solution.user_id == user_id,
            Solution.is_ai_generated == True,
        ).delete(synchronize_session=False)

        persisted: List[Solution] = []
        for approach in approaches:
            for lang, field in (
                ("python", "python_code"),
                ("cpp", "cpp_code"),
                ("rust", "rust_code"),
            ):
                code = str(approach.get(field) or "")
                if lang == "rust" and not code.strip():
                    continue
                if not code and lang != "rust":
                    code = ""
                sol = Solution(
                    problem_id=problem_id,
                    user_id=user_id,
                    approach_type=str(approach.get("approach_type") or "optimal"),
                    language=lang,
                    source_code=code,
                    explanation=approach.get("description"),
                    time_complexity=approach.get("time_complexity"),
                    space_complexity=approach.get("space_complexity"),
                    correctness_notes=approach.get("correctness_notes"),
                    is_ai_generated=True,
                )
                db.add(sol)
                persisted.append(sol)

        db.commit()
        for s in persisted:
            db.refresh(s)
        return self._serialize_solutions(persisted)

    def _get_cached_result(
        self,
        db: Session,
        user_id: UUID,
        problem_id: UUID,
    ) -> Optional[Dict[str, Any]]:
        """Return cached v2 full analysis if already computed for this user."""
        cached = (
            db.query(ProblemAnalysis)
            .filter(
                ProblemAnalysis.problem_id == problem_id,
                ProblemAnalysis.user_id == user_id,
                ProblemAnalysis.prompt_version == PROMPT_VERSION,
            )
            .order_by(ProblemAnalysis.created_at.desc())
            .first()
        )
        if not cached or not isinstance(cached.analysis, dict):
            return None
        payload = cached.analysis
        if "problem_analysis" not in payload or "pattern_detection" not in payload:
            return None

        db_solutions = (
            db.query(Solution)
            .filter(Solution.problem_id == problem_id, Solution.user_id == user_id)
            .order_by(Solution.created_at.asc())
            .all()
        )
        return {
            "problem_id": str(problem_id),
            "cached": True,
            "cache_scope": "user",
            "analysis": payload.get("problem_analysis", {}),
            "pattern_detection": payload.get("pattern_detection", {}),
            "approaches": payload.get("approaches", []),
            "solutions": self._serialize_solutions(db_solutions),
            "complexity": payload.get("complexity", {}),
            "explanation": payload.get("explanation", {}),
            "recommendations": payload.get("recommendations", {}),
            "provider": cached.provider or "cached",
            "model": cached.model or "cached",
            "analyzed_at": cached.created_at.isoformat() if cached.created_at else datetime.now(timezone.utc).isoformat(),
            "collaboration": payload.get("collaboration", {"skipped_agents": {}, "agent_retries": {}}),
        }

    def _try_clone_global_cache(
        self,
        db: Session,
        user_id: UUID,
        problem: Problem,
    ) -> Optional[Dict[str, Any]]:
        """Look up shared CanonicalAnalysis across users and materialize locally with 0 LLM calls."""
        canonical_key, _, _ = self._compute_canonical_key(problem)
        try:
            canon = (
                db.query(CanonicalAnalysis)
                .filter(CanonicalAnalysis.canonical_key == canonical_key)
                .first()
            )
        except Exception as exc:
            logger.debug("Canonical cache lookup skipped: %s", exc)
            db.rollback()
            return None

        if not canon or not isinstance(canon.analysis_json, dict):
            return None
        payload = canon.analysis_json
        if "problem_analysis" not in payload or "pattern_detection" not in payload:
            return None

        self._upsert_problem_patterns(db, problem.id, payload.get("pattern_detection") or {})
        serialized_solutions = self._replace_ai_solutions(
            db, problem.id, user_id, list(payload.get("approaches") or [])
        )
        cloned_payload = dict(payload)
        db.add(
            ProblemAnalysis(
                problem_id=problem.id,
                user_id=user_id,
                analysis=cloned_payload,
                model=canon.model or "cached",
                provider=canon.provider or "canonical-cache",
                prompt_version=PROMPT_VERSION,
            )
        )
        canon.hit_count = int(canon.hit_count or 0) + 1
        db.commit()

        return {
            "problem_id": str(problem.id),
            "cached": True,
            "cache_scope": "global",
            "analysis": payload.get("problem_analysis", {}),
            "pattern_detection": payload.get("pattern_detection", {}),
            "approaches": payload.get("approaches", []),
            "solutions": serialized_solutions,
            "complexity": payload.get("complexity", {}),
            "explanation": payload.get("explanation", {}),
            "recommendations": payload.get("recommendations", {}),
            "provider": canon.provider or "canonical-cache",
            "model": canon.model or "cached",
            "analyzed_at": datetime.now(timezone.utc).isoformat(),
            "collaboration": payload.get("collaboration", {"skipped_agents": {}, "agent_retries": {}}),
        }

    def _upsert_canonical_cache(
        self,
        db: Session,
        problem: Problem,
        full_payload: Dict[str, Any],
        provider: str,
        model: str,
    ) -> None:
        """Store or update canonical problem analysis so future users pay 0 LLM quota."""
        canonical_key, plat, ident = self._compute_canonical_key(problem)
        try:
            existing = (
                db.query(CanonicalAnalysis)
                .filter(CanonicalAnalysis.canonical_key == canonical_key)
                .first()
            )
            if existing:
                existing.analysis_json = full_payload
                existing.provider = provider
                existing.model = model
            else:
                db.add(
                    CanonicalAnalysis(
                        canonical_key=canonical_key,
                        platform=plat,
                        problem_identifier=ident,
                        prompt_version=PROMPT_VERSION,
                        analysis_json=full_payload,
                        provider=provider,
                        model=model,
                        hit_count=0,
                    )
                )
            db.commit()
        except Exception as exc:
            logger.debug("Canonical cache upsert skipped: %s", exc)
            db.rollback()

    def _finalize_and_persist_analysis(
        self,
        db: Session,
        problem: Problem,
        user_id: UUID,
        context: OrchestrationContext,
        effective_provider: str,
        effective_model: str,
    ) -> Dict[str, Any]:
        """Persist solutions, unified ProblemAnalysis v2 payload, and shared CanonicalAnalysis cache."""
        serialized_solutions = self._replace_ai_solutions(
            db, problem.id, user_id, list(context.solutions or [])
        )
        collaboration_meta = {
            "skipped_agents": context.skip_reasons,
            "agent_retries": context.retry_count,
            "usage_by_agent": context.usage_by_agent,
        }
        full_payload = {
            **(context.analysis or {}),
            "primary_pattern": (context.pattern_detection or {}).get("primary_pattern"),
            "problem_analysis": context.analysis or {},
            "pattern_detection": context.pattern_detection or {},
            "approaches": context.solutions or [],
            "complexity": context.complexity or {},
            "explanation": context.explanation or {},
            "recommendations": context.recommendations or {},
            "collaboration": collaboration_meta,
        }

        db_analysis = ProblemAnalysis(
            problem_id=problem.id,
            user_id=user_id,
            analysis=full_payload,
            model=effective_model,
            provider=effective_provider,
            prompt_version=PROMPT_VERSION,
        )
        db.add(db_analysis)
        db.commit()

        # Share verified result globally unless generated by a local/custom test run
        self._upsert_canonical_cache(db, problem, full_payload, effective_provider, effective_model)

        return {
            "problem_id": str(problem.id),
            "cached": False,
            "cache_scope": "none",
            "analysis": context.analysis or {},
            "pattern_detection": context.pattern_detection or {},
            "approaches": context.solutions or [],
            "solutions": serialized_solutions,
            "complexity": context.complexity or {},
            "explanation": context.explanation or {},
            "recommendations": context.recommendations or {},
            "provider": effective_provider,
            "model": effective_model,
            "analyzed_at": datetime.now(timezone.utc).isoformat(),
            "collaboration": collaboration_meta,
        }

    def persist_local_analysis(
        self,
        user_id: UUID,
        problem_id: UUID,
        stage1: Stage1StrategyOutput,
        stage2: Stage2SynthesisOutput,
        provider_name: str = "local-ollama",
        model_name: str = "local",
    ) -> Dict[str, Any]:
        """Validate & persist an analysis generated on the user's own Ollama/LM Studio hardware."""
        if SessionLocal is None:
            raise RuntimeError("Database session factory is not configured")

        db = SessionLocal()
        try:
            problem = (
                db.query(Problem)
                .filter(Problem.id == problem_id, Problem.user_id == user_id)
                .first()
            )
            if not problem:
                raise ValueError(f"Problem {problem_id} not found")

            context = OrchestrationContext()
            context.analysis = stage1.problem_analysis.model_dump()
            context.pattern_detection = stage1.pattern_detection.model_dump()
            context.recommendations = stage1.recommendations.model_dump()
            context.solutions = [a.model_dump() for a in stage2.approaches]
            context.complexity = stage2.complexity.model_dump()
            context.explanation = stage2.explanation.model_dump()

            self._upsert_problem_patterns(db, problem_id, context.pattern_detection)
            db.commit()

            return self._finalize_and_persist_analysis(
                db=db,
                problem=problem,
                user_id=user_id,
                context=context,
                effective_provider=provider_name,
                effective_model=model_name,
            )
        finally:
            db.close()

    async def analyze_problem(
        self,
        user_id: UUID,
        problem_id: UUID,
        force_refresh: bool = False,
        provider_override: Optional[LLMProvider] = None,
    ) -> Dict[str, Any]:
        """Run the consolidated 2-stage analysis pipeline (serialized per problem_id)."""
        async with self._get_lock(problem_id):
            return await self._analyze_problem_locked(
                user_id=user_id,
                problem_id=problem_id,
                force_refresh=force_refresh,
                provider_override=provider_override,
            )

    async def _analyze_problem_locked(
        self,
        user_id: UUID,
        problem_id: UUID,
        force_refresh: bool = False,
        provider_override: Optional[LLMProvider] = None,
    ) -> Dict[str, Any]:
        """Internal consolidated 2-call pipeline with user + global canonical cache."""
        if SessionLocal is None:
            raise RuntimeError("Database session factory is not configured")

        db = SessionLocal()
        context = OrchestrationContext()

        try:
            problem = db.query(Problem).filter(Problem.id == problem_id).first()
            if not problem:
                raise ValueError(f"Problem {problem_id} not found")

            if not force_refresh:
                cached_result = self._get_cached_result(db, user_id, problem_id)
                if cached_result is not None:
                    logger.info("Returning user-cached v2 analysis for problem %s", problem_id)
                    return cached_result

                global_cached = self._try_clone_global_cache(db, user_id, problem)
                if global_cached is not None:
                    logger.info("Returning global canonical cache hit for problem %s (0 LLM calls)", problem_id)
                    return global_cached

            primary = provider_override or self.provider_manager.get_primary()
            provider_name = primary.name if primary else "none"
            model_name = primary.model if primary else "none"

            history_rows = (
                db.query(LearningRecord)
                .filter(LearningRecord.user_id == user_id)
                .all()
            )
            history_dict = [
                {
                    "problem_id": str(r.problem_id),
                    "status": r.status,
                    "independent_attempt": r.independent_attempt,
                    "confidence_rating": r.confidence_rating,
                }
                for r in history_rows
            ]

            # =========================================================
            # Stage 1 (Call 1/2): Problem Breakdown + Pattern + Study Recommendations
            # =========================================================
            stage1: Stage1StrategyOutput = await self._run_with_feedback(
                db,
                user_id,
                provider_name,
                model_name,
                "consolidated_strategy",
                problem_id,
                agent_func=lambda ctx: self.consolidated.run_stage1_strategy(
                    problem_title=problem.title,
                    problem_description=problem.description,
                    constraints=problem.constraints or [],
                    examples=problem.examples or [],
                    platform=problem.platform,
                    learning_history=history_dict,
                    context=ctx,
                    provider_override=provider_override,
                    tags=problem.tags or [],
                ),
                agent_name="consolidated_strategy",
                context=context,
            )
            context.analysis = stage1.problem_analysis.model_dump()
            context.pattern_detection = stage1.pattern_detection.model_dump()
            context.recommendations = stage1.recommendations.model_dump()

            self._upsert_problem_patterns(db, problem_id, context.pattern_detection)
            db.commit()

            # =========================================================
            # Stage 2 (Call 2/2): 3-Tier Code + Complexity + Explanation
            # =========================================================
            stage2: Stage2SynthesisOutput = await self._run_with_feedback(
                db,
                user_id,
                provider_name,
                model_name,
                "consolidated_synthesis",
                problem_id,
                agent_func=lambda ctx: self.consolidated.run_stage2_synthesis(
                    problem_title=problem.title,
                    problem_description=problem.description,
                    stage1=stage1,
                    context=ctx,
                    provider_override=provider_override,
                ),
                agent_name="consolidated_synthesis",
                context=context,
            )
            context.solutions = [a.model_dump() for a in stage2.approaches]
            context.complexity = stage2.complexity.model_dump()
            context.explanation = stage2.explanation.model_dump()

            first_usage = next(iter(context.usage_by_agent.values()), {})
            effective_provider = first_usage.get("provider") or provider_name
            effective_model = first_usage.get("model") or model_name

            result = self._finalize_and_persist_analysis(
                db=db,
                problem=problem,
                user_id=user_id,
                context=context,
                effective_provider=effective_provider,
                effective_model=effective_model,
            )
            logger.info(
                "Consolidated 2-call analysis complete for problem %s by user %s via %s/%s",
                problem_id,
                user_id,
                effective_provider,
                effective_model,
            )
            return result
        finally:
            db.close()

    async def generate_visual_trace(
        self,
        user_id: UUID,
        problem_id: UUID,
        custom_input: Optional[str] = None,
        force_refresh: bool = False,
        provider_override: Optional[LLMProvider] = None,
    ) -> Dict[str, Any]:
        """Generate (or retrieve cached) interactive VisualTrace simulation for a problem."""
        if SessionLocal is None:
            raise RuntimeError("Database session factory is not configured")

        db = SessionLocal()
        try:
            problem = db.query(Problem).filter(Problem.id == problem_id).first()
            if not problem:
                raise ValueError(f"Problem {problem_id} not found")

            latest_analysis = (
                db.query(ProblemAnalysis)
                .filter(
                    ProblemAnalysis.problem_id == problem_id,
                    ProblemAnalysis.user_id == user_id,
                )
                .order_by(ProblemAnalysis.created_at.desc())
                .first()
            )

            primary_pattern = None
            secondary_patterns: List[str] = []
            data_structures: List[str] = []
            if latest_analysis and isinstance(latest_analysis.analysis, dict):
                pd = latest_analysis.analysis.get("pattern_detection") or {}
                primary_pattern = pd.get("primary_pattern") or latest_analysis.analysis.get("primary_pattern")
                secondary_patterns = list(pd.get("secondary_patterns") or [])
                data_structures = list(pd.get("data_structures") or [])

            from app.agents.visual_trace_generator import infer_preferred_visualizer_type

            problem_tags = list(problem.tags or [])
            preferred_type = infer_preferred_visualizer_type(
                tags=problem_tags,
                primary_pattern=primary_pattern,
                problem_description=problem.description,
                secondary_patterns=secondary_patterns,
                data_structures=data_structures,
            )

            # Return cached visual_trace if default input, not forcing refresh, AND matches preferred structural mode
            if (
                not force_refresh
                and not (custom_input and custom_input.strip())
                and latest_analysis
                and isinstance(latest_analysis.analysis, dict)
                and latest_analysis.analysis.get("visual_trace")
            ):
                cached_trace = dict(latest_analysis.analysis["visual_trace"])
                stale_mismatch = (
                    preferred_type in ("graph", "tree")
                    and (
                        cached_trace.get("visualizer_type") != preferred_type
                        or not cached_trace.get("nodes")
                    )
                )
                if not stale_mismatch:
                    cached_trace["cached"] = True
                    return cached_trace

            opt_sol = (
                db.query(Solution)
                .filter(
                    Solution.problem_id == problem_id,
                    Solution.user_id == user_id,
                    Solution.language == "python",
                )
                .order_by(Solution.created_at.desc())
                .first()
            )

            primary = provider_override or self.provider_manager.get_primary()
            prov_name = primary.name if primary else "none"
            mod_name = primary.model if primary else "none"

            run = self._create_agent_run(db, user_id, prov_name, mod_name, "visual_simulation", problem_id)
            try:
                trace = await self.visual_trace_generator.generate_trace(
                    problem_title=problem.title,
                    problem_description=problem.description,
                    primary_pattern=primary_pattern,
                    optimal_code=opt_sol.source_code if opt_sol else None,
                    custom_input=custom_input,
                    provider_override=provider_override,
                    tags=problem_tags,
                    secondary_patterns=secondary_patterns,
                    data_structures=data_structures,
                )
                self._complete_agent_run(
                    db,
                    run,
                    status=AgentRunStatus.COMPLETED,
                    provider=trace.get("provider"),
                    model=trace.get("model"),
                )
            except Exception as e:
                self._complete_agent_run(db, run, status=AgentRunStatus.FAILED, metadata={"error": str(e)})
                raise

            # Cache default trace inside latest ProblemAnalysis JSONB (or create one if not analyzed yet)
            if not (custom_input and custom_input.strip()):
                if latest_analysis and isinstance(latest_analysis.analysis, dict):
                    updated_payload = dict(latest_analysis.analysis)
                    updated_payload["visual_trace"] = trace
                    latest_analysis.analysis = updated_payload
                    db.commit()
                else:
                    db.add(
                        ProblemAnalysis(
                            problem_id=problem_id,
                            user_id=user_id,
                            analysis={"visual_trace": trace, "primary_pattern": trace.get("pattern_name")},
                            model=trace.get("model"),
                            provider=trace.get("provider"),
                            prompt_version="v2_trace",
                        )
                    )
                    db.commit()

            trace["cached"] = False
            return trace
        finally:
            db.close()

    async def generate_audio_explainer(
        self,
        user_id: UUID,
        problem_id: UUID,
        force_refresh: bool = False,
        provider_override: Optional[LLMProvider] = None,
    ) -> Dict[str, Any]:
        """Generate (or retrieve cached) 2-speaker NotebookLM-style audio explainer synced to VisualTrace."""
        if SessionLocal is None:
            raise RuntimeError("Database session factory is not configured")

        # Ensure a VisualTrace exists first so dialogue turns align with simulation step indices
        trace = await self.generate_visual_trace(
            user_id=user_id,
            problem_id=problem_id,
            force_refresh=force_refresh,
            provider_override=provider_override,
        )

        db = SessionLocal()
        try:
            problem = db.query(Problem).filter(Problem.id == problem_id).first()
            if not problem:
                raise ValueError(f"Problem {problem_id} not found")

            latest_analysis = (
                db.query(ProblemAnalysis)
                .filter(
                    ProblemAnalysis.problem_id == problem_id,
                    ProblemAnalysis.user_id == user_id,
                )
                .order_by(ProblemAnalysis.created_at.desc())
                .first()
            )

            active_visualizer_type = trace.get("visualizer_type")
            if (
                not force_refresh
                and latest_analysis
                and isinstance(latest_analysis.analysis, dict)
                and latest_analysis.analysis.get("audio_explainer")
            ):
                from app.agents.audio_explainer import is_dialogue_resolved

                cached_audio = dict(latest_analysis.analysis["audio_explainer"])
                same_visualizer = cached_audio.get("visualizer_type") == active_visualizer_type
                if same_visualizer and is_dialogue_resolved(cached_audio.get("turns")):
                    cached_audio["cached"] = True
                    cached_audio["visual_trace"] = trace
                    return cached_audio

            primary_pattern = trace.get("pattern_name")
            data_structures: List[str] = []
            if latest_analysis and isinstance(latest_analysis.analysis, dict):
                pd = latest_analysis.analysis.get("pattern_detection") or {}
                data_structures = list(pd.get("data_structures") or [])

            primary = provider_override or self.provider_manager.get_primary()
            prov_name = primary.name if primary else "none"
            mod_name = primary.model if primary else "none"

            run = self._create_agent_run(db, user_id, prov_name, mod_name, "audio_explainer", problem_id)
            try:
                explainer = await self.audio_explainer_generator.generate_explainer(
                    problem_title=problem.title,
                    problem_description=problem.description,
                    primary_pattern=primary_pattern,
                    visual_steps=trace.get("steps") or [],
                    synthesize_audio=True,
                    provider_override=provider_override,
                    tags=list(problem.tags or []),
                    visualizer_type=active_visualizer_type,
                    data_structures=data_structures,
                )
                self._complete_agent_run(
                    db,
                    run,
                    status=AgentRunStatus.COMPLETED,
                    provider=explainer.get("provider"),
                    model=explainer.get("model"),
                )
            except Exception as e:
                self._complete_agent_run(db, run, status=AgentRunStatus.FAILED, metadata={"error": str(e)})
                raise

            if latest_analysis and isinstance(latest_analysis.analysis, dict):
                updated_payload = dict(latest_analysis.analysis)
                updated_payload["audio_explainer"] = explainer
                latest_analysis.analysis = updated_payload
                db.commit()

            out = dict(explainer)
            out["cached"] = False
            out["visual_trace"] = trace
            return out
        finally:
            db.close()
