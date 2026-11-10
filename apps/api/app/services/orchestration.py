"""AI Agent Orchestration Service.

Coordinates the six logical agents:
1. Problem Analyzer
2. Pattern Detector
3. Solution Generator
4. Complexity Analyzer
5. Explanation Generator
6. Learning Recommender

Persists all results to the database via SQLAlchemy.
"""

import logging
from datetime import datetime, timezone
from typing import Any, Dict, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.database.session import SessionLocal
from app.models import Problem, ProblemAnalysis, Solution, AgentRun, Profile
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

logger = logging.getLogger(__name__)


class AgentRunStatus:
    STARTED = "started"
    COMPLETED = "completed"
    FAILED = "failed"


class OrchestrationService:
    """Orchestrates the full DSA analysis pipeline."""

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

    async def analyze_problem(
        self,
        user_id: UUID,
        problem_id: UUID,
    ) -> Dict[str, Any]:
        """Run the full analysis pipeline for a problem.

        Steps:
        1. Analyze problem statement
        2. Detect DSA patterns
        3. Generate solutions
        4. Analyze complexity
        5. Generate explanations
        6. Persist all results

        Returns the complete analysis result dictionary.
        """
        db = SessionLocal()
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
                )
                self._complete_agent_run(
                    db, run1,
                    input_tokens=analysis_output.model_dump().get("input_tokens"),
                    output_tokens=analysis_output.model_dump().get("output_tokens"),
                )
            except Exception as e:
                self._complete_agent_run(db, run1, status=AgentRunStatus.FAILED)
                raise

            analysis_dict = analysis_output.model_dump()

            # Persist problem_analysis
            db_analysis = ProblemAnalysis(
                problem_id=problem_id,
                user_id=user_id,
                analysis=analysis_dict,
                model=model_name,
                provider=provider_name,
                prompt_version="v1",
            )
            db.add(db_analysis)
            db.commit()

            # =========================================================
            # Step 2: Pattern Detector
            # =========================================================
            run2 = self._create_agent_run(
                db, user_id, provider_name, model_name, "pattern_detection", problem_id
            )
            try:
                pattern_output: PatternDetectionOutput = await self.pattern_detector.detect(
                    analysis=analysis_dict,
                )
                self._complete_agent_run(db, run2)
            except Exception as e:
                self._complete_agent_run(db, run2, status=AgentRunStatus.FAILED)
                raise

            pattern_dict = pattern_output.model_dump()

            # Persist problem-pattern associations
            from app.models import Pattern, ProblemPattern

            # Find or create patterns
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
            # Step 3: Solution Generator
            # =========================================================
            run3 = self._create_agent_run(
                db, user_id, provider_name, model_name, "solution_generation", problem_id
            )
            try:
                solution_output: SolutionGenerationOutput = await self.solution_generator.generate(
                    analysis=analysis_dict,
                    pattern_detection=pattern_dict,
                )
                self._complete_agent_run(db, run3)
            except Exception as e:
                self._complete_agent_run(db, run3, status=AgentRunStatus.FAILED)
                raise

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

            # =========================================================
            # Step 4: Complexity Analyzer
            # =========================================================
            run4 = self._create_agent_run(
                db, user_id, provider_name, model_name, "complexity_analysis", problem_id
            )
            try:
                complexity_output: ComplexityAnalysisOutput = await self.complexity_analyzer.analyze(
                    analysis=analysis_dict,
                    solutions=[a.model_dump() for a in solution_output.approaches],
                )
                self._complete_agent_run(db, run4)
            except Exception as e:
                self._complete_agent_run(db, run4, status=AgentRunStatus.FAILED)
                raise

            complexity_dict = complexity_output.model_dump()

            # =========================================================
            # Step 5: Explanation Generator
            # =========================================================
            run5 = self._create_agent_run(
                db, user_id, provider_name, model_name, "explanation_generation", problem_id
            )
            try:
                explanation_output: ExplanationOutput = await self.explanation_generator.generate(
                    analysis=analysis_dict,
                    solutions=[a.model_dump() for a in solution_output.approaches],
                    complexity=complexity_dict,
                )
                self._complete_agent_run(db, run5)
            except Exception as e:
                self._complete_agent_run(db, run5, status=AgentRunStatus.FAILED)
                raise

            explanation_dict = explanation_output.model_dump()

            # =========================================================
            # Step 6: Learning Recommender (uses persisted learning records)
            # =========================================================
            run6 = self._create_agent_run(
                db, user_id, provider_name, model_name, "learning_recommendation", problem_id
            )
            try:
                # Fetch user's learning history
                from app.models import LearningRecord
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
                        analysis=analysis_dict,
                        learning_history=history_dict,
                    )
                )
                self._complete_agent_run(db, run6)
            except Exception as e:
                self._complete_agent_run(db, run6, status=AgentRunStatus.FAILED)
                raise

            recommendation_dict = recommendation_output.model_dump()

            # =========================================================
            # Compile final result
            # =========================================================
            result = {
                "problem_id": str(problem_id),
                "analysis": analysis_dict,
                "pattern_detection": pattern_dict,
                "solutions": [a.model_dump() for a in solution_output.approaches],
                "complexity": complexity_dict,
                "explanation": explanation_dict,
                "recommendations": recommendation_dict,
                "provider": provider_name,
                "model": model_name,
                "analyzed_at": datetime.now(timezone.utc).isoformat(),
            }

            logger.info(
                f"Analysis complete for problem {problem_id} by user {user_id} "
                f"via {provider_name}/{model_name}"
            )

            return result

        finally:
            db.close()
