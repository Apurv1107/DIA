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
import logging
from datetime import datetime, timezone
from typing import Any, Dict, Optional, List
from uuid import UUID

from sqlalchemy.orm import Session

from app.database.session import SessionLocal
from app.models import (
    Problem,
    ProblemAnalysis,
    Solution,
    AgentRun,
    Pattern,
    ProblemPattern,
    LearningRecord,
)
from app.providers.manager import ProviderManager
from app.agents.analyzer import ProblemAnalyzer
from app.agents.pattern_detector import PatternDetector
from app.agents.solution_generator import SolutionGenerator
from app.agents.complexity_analyzer import ComplexityAnalyzer
from app.agents.explanation_generator import ExplanationGenerator
from app.agents.learning_recommender import LearningRecommender
from app.agents.visual_trace_generator import VisualTraceGenerator
from app.agents.audio_explainer import AudioExplainerGenerator
from app.agents.schemas import (
    ProblemAnalysisOutput,
    PatternDetectionOutput,
    SolutionGenerationOutput,
    ComplexityAnalysisOutput,
    ExplanationOutput,
    LearningRecommendationOutput,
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
    """Orchestrates the full DSA analysis pipeline with agent collaboration and caching."""

    MIN_PATTERN_CONFIDENCE = 0.5
    MAX_RETRIES = 2

    def __init__(self, provider_manager: ProviderManager):
        self.provider_manager = provider_manager
        self.analyzer = ProblemAnalyzer(provider_manager)
        self.pattern_detector = PatternDetector(provider_manager)
        self.solution_generator = SolutionGenerator(provider_manager)
        self.complexity_analyzer = ComplexityAnalyzer(provider_manager)
        self.explanation_generator = ExplanationGenerator(provider_manager)
        self.learning_recommender = LearningRecommender(provider_manager)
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

    def _get_cached_result(
        self,
        db: Session,
        user_id: UUID,
        problem_id: UUID,
    ) -> Optional[Dict[str, Any]]:
        """Return cached v2 full analysis if already computed."""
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

    async def analyze_problem(
        self,
        user_id: UUID,
        problem_id: UUID,
        force_refresh: bool = False,
    ) -> Dict[str, Any]:
        """Run the full analysis pipeline (serialized per problem_id to prevent concurrent race conditions)."""
        async with self._get_lock(problem_id):
            return await self._analyze_problem_locked(
                user_id=user_id,
                problem_id=problem_id,
                force_refresh=force_refresh,
            )

    async def _analyze_problem_locked(
        self,
        user_id: UUID,
        problem_id: UUID,
        force_refresh: bool = False,
    ) -> Dict[str, Any]:
        """Internal pipeline implementation executed under per-problem lock."""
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
                    logger.info("Returning cached v2 analysis for problem %s", problem_id)
                    return cached_result

            primary = self.provider_manager.get_primary()
            provider_name = primary.name if primary else "none"
            model_name = primary.model if primary else "none"

            # =========================================================
            # Step 1: Problem Analyzer
            # =========================================================
            analysis_output: ProblemAnalysisOutput = await self._run_with_feedback(
                db,
                user_id,
                provider_name,
                model_name,
                "problem_analysis",
                problem_id,
                agent_func=lambda ctx: self.analyzer.analyze(
                    problem_title=problem.title,
                    problem_description=problem.description,
                    constraints=problem.constraints or [],
                    examples=problem.examples or [],
                    platform=problem.platform,
                    context=ctx,
                ),
                agent_name="problem_analyzer",
                context=context,
            )
            context.analysis = analysis_output.model_dump()
            context.hints["focus_areas"] = analysis_output.observations
            context.hints["difficulty_hint"] = analysis_output.difficulty_assessment

            # =========================================================
            # Step 2: Pattern Detector (with confidence feedback loop)
            # =========================================================
            pattern_output: PatternDetectionOutput = await self._run_with_feedback(
                db,
                user_id,
                provider_name,
                model_name,
                "pattern_detection",
                problem_id,
                agent_func=lambda ctx: self.pattern_detector.detect(
                    analysis=context.analysis,
                    context=ctx,
                ),
                agent_name="pattern_detector",
                context=context,
                confidence_field="confidence_score",
                min_confidence=self.MIN_PATTERN_CONFIDENCE,
            )
            context.pattern_detection = pattern_output.model_dump()
            context.hints["primary_pattern"] = pattern_output.primary_pattern
            context.hints["secondary_patterns"] = pattern_output.secondary_patterns
            context.hints["candidate_algorithms"] = pattern_output.candidate_algorithms
            context.hints["data_structures"] = pattern_output.data_structures

            # Deduplicate and safely upsert ProblemPattern associations
            raw_pattern_names = [pattern_output.primary_pattern] + list(pattern_output.secondary_patterns or [])
            seen_lower = set()
            for idx, pname in enumerate(raw_pattern_names):
                clean_name = (pname or "").strip()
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

                confidence = pattern_output.confidence_score if idx == 0 else 0.5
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
                    existing_assoc.reasoning = pattern_output.reasoning
                else:
                    db.add(
                        ProblemPattern(
                            problem_id=problem_id,
                            pattern_id=pattern.id,
                            confidence_score=confidence,
                            reasoning=pattern_output.reasoning,
                        )
                    )
            db.commit()

            # =========================================================
            # Step 3: Solution Generator (conditional)
            # =========================================================
            serialized_solutions: List[Dict[str, Any]] = []
            if not pattern_output.primary_pattern:
                context.skip_reasons["solution_generator"] = "No primary pattern detected"
                run3 = self._create_agent_run(
                    db, user_id, provider_name, model_name, "solution_generation", problem_id
                )
                self._complete_agent_run(db, run3, status=AgentRunStatus.SKIPPED)
                context.solutions = []
            else:
                solution_output: SolutionGenerationOutput = await self._run_with_feedback(
                    db,
                    user_id,
                    provider_name,
                    model_name,
                    "solution_generation",
                    problem_id,
                    agent_func=lambda ctx: self.solution_generator.generate(
                        analysis=context.analysis,
                        pattern_detection=context.pattern_detection,
                        context=ctx,
                    ),
                    agent_name="solution_generator",
                    context=context,
                )
                context.solutions = [a.model_dump() for a in solution_output.approaches]

                # Replace old AI-generated solutions for this problem to prevent duplicates
                db.query(Solution).filter(
                    Solution.problem_id == problem_id,
                    Solution.user_id == user_id,
                    Solution.is_ai_generated == True,
                ).delete(synchronize_session=False)

                persisted_solutions: List[Solution] = []
                for approach in solution_output.approaches:
                    py_sol = Solution(
                        problem_id=problem_id,
                        user_id=user_id,
                        approach_type=approach.approach_type,
                        language="python",
                        source_code=approach.python_code,
                        explanation=approach.description,
                        time_complexity=approach.time_complexity,
                        space_complexity=approach.space_complexity,
                        correctness_notes=approach.correctness_notes,
                        is_ai_generated=True,
                    )
                    cpp_sol = Solution(
                        problem_id=problem_id,
                        user_id=user_id,
                        approach_type=approach.approach_type,
                        language="cpp",
                        source_code=approach.cpp_code,
                        explanation=approach.description,
                        time_complexity=approach.time_complexity,
                        space_complexity=approach.space_complexity,
                        correctness_notes=approach.correctness_notes,
                        is_ai_generated=True,
                    )
                    db.add(py_sol)
                    db.add(cpp_sol)
                    persisted_solutions.extend([py_sol, cpp_sol])

                    if getattr(approach, "rust_code", "").strip():
                        rs_sol = Solution(
                            problem_id=problem_id,
                            user_id=user_id,
                            approach_type=approach.approach_type,
                            language="rust",
                            source_code=approach.rust_code,
                            explanation=approach.description,
                            time_complexity=approach.time_complexity,
                            space_complexity=approach.space_complexity,
                            correctness_notes=approach.correctness_notes,
                            is_ai_generated=True,
                        )
                        db.add(rs_sol)
                        persisted_solutions.append(rs_sol)

                db.commit()
                for s in persisted_solutions:
                    db.refresh(s)
                # Serialize immediately into plain dicts so later commits never expire attributes
                serialized_solutions = self._serialize_solutions(persisted_solutions)

                context.hints["approach_types"] = [a.approach_type for a in solution_output.approaches]

            # =========================================================
            # Step 4 & Step 6 (Parallel): Complexity Analyzer || Learning Recommender
            # =========================================================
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

            run6 = self._create_agent_run(
                db, user_id, provider_name, model_name, "learning_recommendation", problem_id
            )

            if not context.solutions:
                context.skip_reasons["complexity_analyzer"] = "No solutions to analyze"
                run4 = self._create_agent_run(
                    db, user_id, provider_name, model_name, "complexity_analysis", problem_id
                )
                self._complete_agent_run(db, run4, status=AgentRunStatus.SKIPPED)
                context.complexity = {}

                try:
                    rec_out: LearningRecommendationOutput = await self._execute_with_retries(
                        agent_func=lambda ctx: self.learning_recommender.recommend(
                            analysis=context.analysis,
                            learning_history=history_dict,
                            context=ctx,
                        ),
                        agent_name="learning_recommender",
                        context=context,
                    )
                    u6 = context.usage_by_agent.get("learning_recommender", {})
                    self._complete_agent_run(
                        db,
                        run6,
                        provider=u6.get("provider"),
                        model=u6.get("model"),
                        input_tokens=u6.get("input_tokens"),
                        output_tokens=u6.get("output_tokens"),
                    )
                    context.recommendations = rec_out.model_dump()
                except Exception as e:
                    self._complete_agent_run(db, run6, status=AgentRunStatus.FAILED, metadata={"error": str(e)})
                    raise
            else:
                run4 = self._create_agent_run(
                    db, user_id, provider_name, model_name, "complexity_analysis", problem_id
                )
                comp_res, rec_res = await asyncio.gather(
                    self._execute_with_retries(
                        agent_func=lambda ctx: self.complexity_analyzer.analyze(
                            analysis=context.analysis,
                            solutions=context.solutions,
                            context=ctx,
                        ),
                        agent_name="complexity_analyzer",
                        context=context,
                    ),
                    self._execute_with_retries(
                        agent_func=lambda ctx: self.learning_recommender.recommend(
                            analysis=context.analysis,
                            learning_history=history_dict,
                            context=ctx,
                        ),
                        agent_name="learning_recommender",
                        context=context,
                    ),
                    return_exceptions=True,
                )

                if isinstance(comp_res, Exception):
                    self._complete_agent_run(db, run4, status=AgentRunStatus.FAILED, metadata={"error": str(comp_res)})
                else:
                    u4 = context.usage_by_agent.get("complexity_analyzer", {})
                    self._complete_agent_run(
                        db,
                        run4,
                        provider=u4.get("provider"),
                        model=u4.get("model"),
                        input_tokens=u4.get("input_tokens"),
                        output_tokens=u4.get("output_tokens"),
                    )

                if isinstance(rec_res, Exception):
                    self._complete_agent_run(db, run6, status=AgentRunStatus.FAILED, metadata={"error": str(rec_res)})
                else:
                    u6 = context.usage_by_agent.get("learning_recommender", {})
                    self._complete_agent_run(
                        db,
                        run6,
                        provider=u6.get("provider"),
                        model=u6.get("model"),
                        input_tokens=u6.get("input_tokens"),
                        output_tokens=u6.get("output_tokens"),
                    )

                if isinstance(comp_res, Exception):
                    raise comp_res
                if isinstance(rec_res, Exception):
                    raise rec_res

                context.complexity = comp_res.model_dump()
                context.recommendations = rec_res.model_dump()
                context.hints["bottlenecks"] = comp_res.bottlenecks
                context.hints["optimization_opportunities"] = comp_res.optimization_opportunities

            # =========================================================
            # Step 5: Explanation Generator (conditional)
            # =========================================================
            if not context.solutions:
                context.skip_reasons["explanation_generator"] = "No solutions to explain"
                run5 = self._create_agent_run(
                    db, user_id, provider_name, model_name, "explanation_generation", problem_id
                )
                self._complete_agent_run(db, run5, status=AgentRunStatus.SKIPPED)
                context.explanation = {}
            else:
                explanation_output: ExplanationOutput = await self._run_with_feedback(
                    db,
                    user_id,
                    provider_name,
                    model_name,
                    "explanation_generation",
                    problem_id,
                    agent_func=lambda ctx: self.explanation_generator.generate(
                        analysis=context.analysis,
                        solutions=context.solutions,
                        complexity=context.complexity,
                        context=ctx,
                    ),
                    agent_name="explanation_generator",
                    context=context,
                )
                context.explanation = explanation_output.model_dump()
                context.hints["key_concepts"] = explanation_output.real_world_applications

            # Determine actual provider/model used (respecting fallback if triggered)
            first_usage = next(iter(context.usage_by_agent.values()), {})
            effective_provider = first_usage.get("provider") or provider_name
            effective_model = first_usage.get("model") or model_name

            collaboration_meta = {
                "skipped_agents": context.skip_reasons,
                "agent_retries": context.retry_count,
                "usage_by_agent": context.usage_by_agent,
            }

            # =========================================================
            # Persist complete unified ProblemAnalysis (v2)
            # =========================================================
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
                problem_id=problem_id,
                user_id=user_id,
                analysis=full_payload,
                model=effective_model,
                provider=effective_provider,
                prompt_version=PROMPT_VERSION,
            )
            db.add(db_analysis)
            db.commit()

            result = {
                "problem_id": str(problem_id),
                "cached": False,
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

            logger.info(
                "Analysis complete for problem %s by user %s via %s/%s (retries=%s)",
                problem_id,
                user_id,
                effective_provider,
                effective_model,
                dict(context.retry_count),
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

            # Return cached visual_trace if default input and not forcing refresh
            if (
                not force_refresh
                and not (custom_input and custom_input.strip())
                and latest_analysis
                and isinstance(latest_analysis.analysis, dict)
                and latest_analysis.analysis.get("visual_trace")
            ):
                cached_trace = dict(latest_analysis.analysis["visual_trace"])
                cached_trace["cached"] = True
                return cached_trace

            primary_pattern = None
            if latest_analysis and isinstance(latest_analysis.analysis, dict):
                primary_pattern = (
                    (latest_analysis.analysis.get("pattern_detection") or {}).get("primary_pattern")
                    or latest_analysis.analysis.get("primary_pattern")
                )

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

            primary = self.provider_manager.get_primary()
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
    ) -> Dict[str, Any]:
        """Generate (or retrieve cached) 2-speaker NotebookLM-style audio explainer synced to VisualTrace."""
        if SessionLocal is None:
            raise RuntimeError("Database session factory is not configured")

        # Ensure a VisualTrace exists first so dialogue turns align with simulation step indices
        trace = await self.generate_visual_trace(
            user_id=user_id,
            problem_id=problem_id,
            force_refresh=False,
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

            if (
                not force_refresh
                and latest_analysis
                and isinstance(latest_analysis.analysis, dict)
                and latest_analysis.analysis.get("audio_explainer")
            ):
                from app.agents.audio_explainer import is_dialogue_resolved

                cached_audio = dict(latest_analysis.analysis["audio_explainer"])
                if is_dialogue_resolved(cached_audio.get("turns")):
                    cached_audio["cached"] = True
                    cached_audio["visual_trace"] = trace
                    return cached_audio

            primary_pattern = trace.get("pattern_name")
            primary = self.provider_manager.get_primary()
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
