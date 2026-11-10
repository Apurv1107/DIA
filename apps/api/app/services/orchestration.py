"""AI Agent Orchestration Service with Multi-Agent Collaboration.

Coordinates the six logical agents with enhanced collaboration features:
1. Problem Analyzer
2. Pattern Detector
3. Solution Generator
4. Complexity Analyzer
5. Explanation Generator
6. Learning Recommender

Collaboration features:
- Shared context: agents read outputs from previous agents
- Conditional workflows: skip agents based on confidence/results
- Feedback loops: retry with refined prompts when confidence is low
- Agent-to-agent hints: pattern detector guides solution generator focus

Persists all results to the database via SQLAlchemy.
"""

import logging
from datetime import datetime, timezone
from typing import Any, Dict, Optional, List
from uuid import UUID

from sqlalchemy.orm import Session

from app.database.session import SessionLocal
from app.models import Problem, ProblemAnalysis, Solution, AgentRun, Profile, Pattern, ProblemPattern, LearningRecord
from app.providers.manager import ProviderManager
from app.agents.analyzer import ProblemAnalyzer
from app.agents.pattern_detector import PatternDetector
from app.agents.solution_generator import SolutionGenerator
from app.agents.complexity_analyzer import ComplexityAnalyzer
from app.agents.explanation_generator import ExplanationGenerator
from app.agents.learning_recommender import LearningRecommender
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


class AgentRunStatus:
    STARTED = "started"
    COMPLETED = "completed"
    FAILED = "failed"
    SKIPPED = "skipped"


class OrchestrationService:
    """Orchestrates the full DSA analysis pipeline with agent collaboration."""

    # Minimum confidence threshold for pattern detection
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
        input_tokens: Optional[int] = None,
        output_tokens: Optional[int] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ):
        run.status = status
        run.input_tokens = input_tokens
        run.output_tokens = output_tokens
        run.execution_metadata = metadata or {}
        db.commit()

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
        """Run an agent with feedback loop support.

        If the agent produces output with confidence below min_confidence,
        retry with a refined prompt (hints from context are added).
        """
        run = self._create_agent_run(
            db, user_id, provider_name, model_name, task_type, problem_id
        )

        last_error = None
        for attempt in range(max_retries + 1):
            try:
                output = await agent_func(context)
                # Check confidence if specified
                if confidence_field and min_confidence > 0:
                    conf = getattr(output, confidence_field, 1.0) or 1.0
                    if conf < min_confidence and attempt < max_retries:
                        # Add hint for retry
                        context.hints[f"{agent_name}_retry"] = {
                            "attempt": attempt + 1,
                            "confidence": conf,
                            "suggestion": f"Low confidence ({conf:.2f}), refine analysis with more detail.",
                        }
                        logger.warning(
                            f"{agent_name} confidence {conf:.2f} below threshold {min_confidence}, "
                            f"retrying (attempt {attempt + 1}/{max_retries})"
                        )
                        context.retry_count[agent_name] = attempt + 1
                        continue

                self._complete_agent_run(db, run)
                return output

            except Exception as e:
                last_error = e
                if attempt < max_retries:
                    logger.warning(
                        f"{agent_name} failed (attempt {attempt + 1}/{max_retries}): {e}"
                    )
                    context.hints[f"{agent_name}_error"] = str(e)
                    continue
                break

        self._complete_agent_run(db, run, status=AgentRunStatus.FAILED)
        raise last_error or Exception(f"{agent_name} failed after {max_retries} retries")

    async def analyze_problem(
        self,
        user_id: UUID,
        problem_id: UUID,
    ) -> Dict[str, Any]:
        """Run the full analysis pipeline with agent collaboration.

        Pipeline with collaboration:
        1. Problem Analyzer → produces analysis + hints for pattern detector
        2. Pattern Detector (with feedback loop on low confidence)
           → produces patterns + hints for solution generator
        3. Solution Generator (conditional: skip if no patterns)
           → produces solutions + hints for complexity analyzer
        4. Complexity Analyzer
           → produces complexity + hints for explanation generator
        5. Explanation Generator (conditional: skip if no solutions)
           → produces explanation + hints for learning recommender
        6. Learning Recommender

        Returns the complete analysis result dictionary.
        """
        db = SessionLocal()
        context = OrchestrationContext()

        try:
            problem = db.query(Problem).filter(Problem.id == problem_id).first()
            if not problem:
                raise ValueError(f"Problem {problem_id} not found")

            # Get provider info for agent run tracking
            primary = self.provider_manager.get_primary()
            provider_name = primary.name if primary else "none"
            model_name = primary.model if primary else "none"

            # =========================================================
            # Step 1: Problem Analyzer
            # =========================================================
            run1 = self._create_agent_run(
                db, user_id, provider_name, model_name, "problem_analysis", problem_id
            )
            try:
                analysis_output: ProblemAnalysisOutput = await self.analyzer.analyze(
                    problem_title=problem.title,
                    problem_description=problem.description,
                    constraints=problem.constraints or [],
                    examples=problem.examples or [],
                    platform=problem.platform,
                    context=context,
                )
                self._complete_agent_run(db, run1)
            except Exception as e:
                self._complete_agent_run(db, run1, status=AgentRunStatus.FAILED)
                raise

            context.analysis = analysis_output.model_dump()

            # Pass hints to pattern detector
            context.hints["focus_areas"] = analysis_output.observations
            context.hints["difficulty_hint"] = analysis_output.difficulty_assessment

            # Persist problem_analysis
            db_analysis = ProblemAnalysis(
                problem_id=problem_id,
                user_id=user_id,
                analysis=context.analysis,
                model=model_name,
                provider=provider_name,
                prompt_version="v1",
            )
            db.add(db_analysis)
            db.commit()

            # =========================================================
            # Step 2: Pattern Detector (with feedback loop)
            # =========================================================
            run2 = self._create_agent_run(
                db, user_id, provider_name, model_name, "pattern_detection", problem_id
            )
            try:
                pattern_output: PatternDetectionOutput = await self._run_with_feedback(
                    db, user_id, provider_name, model_name, "pattern_detection", problem_id,
                    agent_func=lambda ctx: self.pattern_detector.detect(
                        analysis=context.analysis,
                        context=ctx,
                    ),
                    agent_name="pattern_detector",
                    context=context,
                    confidence_field="confidence_score",
                    min_confidence=self.MIN_PATTERN_CONFIDENCE,
                )
            except Exception as e:
                self._complete_agent_run(db, run2, status=AgentRunStatus.FAILED)
                raise

            context.pattern_detection = pattern_output.model_dump()

            # Pass hints to solution generator
            context.hints["primary_pattern"] = pattern_output.primary_pattern
            context.hints["secondary_patterns"] = pattern_output.secondary_patterns
            context.hints["candidate_algorithms"] = pattern_output.candidate_algorithms
            context.hints["data_structures"] = pattern_output.data_structures

            # Persist problem-pattern associations
            pattern_names = [pattern_output.primary_pattern] + pattern_output.secondary_patterns
            for i, pname in enumerate(pattern_names):
                if not pname:
                    continue
                pattern = (
                    db.query(Pattern)
                    .filter(Pattern.name.ilike(pname))
                    .first()
                )
                if not pattern:
                    pattern = Pattern(
                        name=pname,
                        description="",
                        category="",
                        prerequisites=[],
                    )
                    db.add(pattern)
                    db.flush()
                confidence = pattern_output.confidence_score if i == 0 else 0.5
                problem_pattern = ProblemPattern(
                    problem_id=problem_id,
                    pattern_id=pattern.id,
                    confidence_score=confidence,
                    reasoning=pattern_output.reasoning,
                )
                db.add(problem_pattern)

            db.commit()

            # =========================================================
            # Step 3: Solution Generator (conditional)
            # =========================================================
            if not pattern_output.primary_pattern:
                context.skip_reasons["solution_generator"] = "No primary pattern detected"
                run3 = self._create_agent_run(
                    db, user_id, provider_name, model_name, "solution_generation", problem_id
                )
                self._complete_agent_run(db, run3, status=AgentRunStatus.SKIPPED)
                context.solutions = []
            else:
                run3 = self._create_agent_run(
                    db, user_id, provider_name, model_name, "solution_generation", problem_id
                )
                try:
                    solution_output: SolutionGenerationOutput = await self.solution_generator.generate(
                        analysis=context.analysis,
                        pattern_detection=context.pattern_detection,
                        context=context,
                    )
                    self._complete_agent_run(db, run3)
                except Exception as e:
                    self._complete_agent_run(db, run3, status=AgentRunStatus.FAILED)
                    raise

                context.solutions = [a.model_dump() for a in solution_output.approaches]

                # Persist solutions (Python and C++)
                for approach in solution_output.approaches:
                    db_solution = Solution(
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
                    db.add(db_solution)

                    db_solution_cpp = Solution(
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
                    db.add(db_solution_cpp)

                db.commit()

                # Pass hints to complexity analyzer
                context.hints["approach_types"] = [
                    a.approach_type for a in solution_output.approaches
                ]

            # =========================================================
            # Step 4: Complexity Analyzer (conditional)
            # =========================================================
            if not context.solutions:
                context.skip_reasons["complexity_analyzer"] = "No solutions to analyze"
                run4 = self._create_agent_run(
                    db, user_id, provider_name, model_name, "complexity_analysis", problem_id
                )
                self._complete_agent_run(db, run4, status=AgentRunStatus.SKIPPED)
                context.complexity = {}
            else:
                run4 = self._create_agent_run(
                    db, user_id, provider_name, model_name, "complexity_analysis", problem_id
                )
                try:
                    complexity_output: ComplexityAnalysisOutput = await self.complexity_analyzer.analyze(
                        analysis=context.analysis,
                        solutions=context.solutions,
                        context=context,
                    )
                    self._complete_agent_run(db, run4)
                except Exception as e:
                    self._complete_agent_run(db, run4, status=AgentRunStatus.FAILED)
                    raise

                context.complexity = complexity_output.model_dump()

                # Pass hints to explanation generator
                context.hints["bottlenecks"] = complexity_output.bottlenecks
                context.hints["optimization_opportunities"] = (
                    complexity_output.optimization_opportunities
                )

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
                run5 = self._create_agent_run(
                    db, user_id, provider_name, model_name, "explanation_generation", problem_id
                )
                try:
                    explanation_output: ExplanationOutput = await self.explanation_generator.generate(
                        analysis=context.analysis,
                        solutions=context.solutions,
                        complexity=context.complexity,
                        context=context,
                    )
                    self._complete_agent_run(db, run5)
                except Exception as e:
                    self._complete_agent_run(db, run5, status=AgentRunStatus.FAILED)
                    raise

                context.explanation = explanation_output.model_dump()

                # Pass hints to learning recommender
                context.hints["key_concepts"] = explanation_output.real_world_applications

            # =========================================================
            # Step 6: Learning Recommender (uses persisted learning records)
            # =========================================================
            run6 = self._create_agent_run(
                db, user_id, provider_name, model_name, "learning_recommendation", problem_id
            )
            try:
                # Fetch user's learning history
                history = (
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
                    for r in history
                ]

                recommendation_output: LearningRecommendationOutput = (
                    await self.learning_recommender.recommend(
                        analysis=context.analysis,
                        learning_history=history_dict,
                        context=context,
                    )
                )
                self._complete_agent_run(db, run6)
            except Exception as e:
                self._complete_agent_run(db, run6, status=AgentRunStatus.FAILED)
                raise

            context.recommendations = recommendation_output.model_dump()

            # =========================================================
            # Compile final result
            # =========================================================
            result = {
                "problem_id": str(problem_id),
                "analysis": context.analysis,
                "pattern_detection": context.pattern_detection,
                "solutions": context.solutions or [],
                "complexity": context.complexity,
                "explanation": context.explanation,
                "recommendations": context.recommendations,
                "provider": provider_name,
                "model": model_name,
                "analyzed_at": datetime.now(timezone.utc).isoformat(),
                "collaboration": {
                    "skipped_agents": context.skip_reasons,
                    "agent_retries": context.retry_count,
                    "agent_hints": context.hints,
                },
            }

            logger.info(
                f"Analysis complete for problem {problem_id} by user {user_id} "
                f"via {provider_name}/{model_name}. "
                f"Skipped: {list(context.skip_reasons.keys())}, "
                f"Retries: {dict(context.retry_count)}"
            )

            return result

        finally:
            db.close()
