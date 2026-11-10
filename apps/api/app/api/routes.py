import logging
from typing import Any, Dict, List, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from sqlalchemy import desc, func

from app.api.deps import DbSession, CurrentUser
from app.models import Problem, ProblemAnalysis, Solution, LearningRecord, Profile
from app.providers.manager import ProviderManager
from app.services.orchestration import OrchestrationService
from app.api.auth_routes import router as auth_router
from app.schemas import (
    ProblemCreate,
    ProblemUpdate,
    ProblemResponse,
    ProblemAnalysisCreate,
    ProblemAnalysisResponse,
    SolutionCreate,
    SolutionResponse,
    LearningRecordCreate,
    LearningRecordResponse,
)

router = APIRouter(prefix="/api/v1")

# Include auth routes
router.include_router(auth_router)

# ---------------------------------------------------------------------------
# Orchestration service dependency (initialized in main.py lifespan)
# ---------------------------------------------------------------------------
_orchestration_service: Optional[OrchestrationService] = None
_provider_manager: Optional[ProviderManager] = None


def init_orchestration(provider_manager: ProviderManager, orchestration: OrchestrationService):
    global _orchestration_service, _provider_manager
    _orchestration_service = orchestration
    _provider_manager = provider_manager


def get_orchestration() -> OrchestrationService:
    if _orchestration_service is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Orchestration service not initialized",
        )
    return _orchestration_service


def get_provider_manager() -> ProviderManager:
    if _provider_manager is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Provider manager not initialized",
        )
    return _provider_manager


# ============================================
# Auth / Me
# ============================================

@router.get("/me", response_model=dict)
async def get_current_user(current_user: CurrentUser, db: DbSession):
    profile = db.query(Profile).filter(Profile.id == current_user).first()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return {"id": str(profile.id), "email": profile.email, "full_name": profile.full_name}


# ============================================
# Problems CRUD
# ============================================

@router.post("/problems", response_model=ProblemResponse, status_code=status.HTTP_201_CREATED)
def create_problem(
    problem_in: ProblemCreate,
    current_user: CurrentUser,
    db: DbSession,
):
    db_problem = Problem(
        **problem_in.model_dump(),
        user_id=current_user,
    )
    db.add(db_problem)
    db.commit()
    db.refresh(db_problem)
    return db_problem


@router.get("/problems", response_model=List[ProblemResponse])
def list_problems(
    current_user: CurrentUser,
    db: DbSession,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
):
    return (
        db.query(Problem)
        .filter(Problem.user_id == current_user)
        .order_by(desc(Problem.created_at))
        .offset(skip)
        .limit(limit)
        .all()
    )


@router.get("/problems/{problem_id}", response_model=ProblemResponse)
def get_problem(
    problem_id: UUID,
    current_user: CurrentUser,
    db: DbSession,
):
    problem = (
        db.query(Problem)
        .filter(Problem.id == problem_id, Problem.user_id == current_user)
        .first()
    )
    if not problem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")
    return problem


@router.put("/problems/{problem_id}", response_model=ProblemResponse)
def update_problem(
    problem_id: UUID,
    problem_in: ProblemUpdate,
    current_user: CurrentUser,
    db: DbSession,
):
    problem = (
        db.query(Problem)
        .filter(Problem.id == problem_id, Problem.user_id == current_user)
        .first()
    )
    if not problem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")

    update_data = problem_in.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(problem, field, value)

    db.commit()
    db.refresh(problem)
    return problem


@router.delete("/problems/{problem_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_problem(
    problem_id: UUID,
    current_user: CurrentUser,
    db: DbSession,
):
    problem = (
        db.query(Problem)
        .filter(Problem.id == problem_id, Problem.user_id == current_user)
        .first()
    )
    if not problem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")

    db.delete(problem)
    db.commit()
    return None


# ============================================
# Problem Analysis
# ============================================

@router.post("/problems/{problem_id}/analyze", response_model=ProblemAnalysisResponse, status_code=status.HTTP_201_CREATED)
def create_analysis(
    problem_id: UUID,
    analysis_in: ProblemAnalysisCreate,
    current_user: CurrentUser,
    db: DbSession,
):
    # Verify problem ownership
    problem = (
        db.query(Problem)
        .filter(Problem.id == problem_id, Problem.user_id == current_user)
        .first()
    )
    if not problem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")

    db_analysis = ProblemAnalysis(
        **analysis_in.model_dump(),
        user_id=current_user,
    )
    db.add(db_analysis)
    db.commit()
    db.refresh(db_analysis)
    return db_analysis


@router.get("/problems/{problem_id}/analysis", response_model=List[ProblemAnalysisResponse])
def list_analyses(
    problem_id: UUID,
    current_user: CurrentUser,
    db: DbSession,
):
    # Verify problem ownership
    problem = (
        db.query(Problem)
        .filter(Problem.id == problem_id, Problem.user_id == current_user)
        .first()
    )
    if not problem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")

    return (
        db.query(ProblemAnalysis)
        .filter(ProblemAnalysis.problem_id == problem_id)
        .order_by(ProblemAnalysis.created_at.desc())
        .all()
    )


@router.post(
    "/problems/{problem_id}/analyze-full",
    response_model=Dict[str, Any],
    status_code=status.HTTP_200_OK,
)
async def analyze_problem_full(
    problem_id: UUID,
    current_user: CurrentUser,
    db: DbSession,
    orchestration: OrchestrationService = Depends(get_orchestration),
):
    """Run the full AI analysis pipeline for a problem.

    Steps: Problem Analyzer → Pattern Detector → Solution Generator →
    Complexity Analyzer → Explanation Generator → Learning Recommender.

    All results are persisted to the database.
    """
    # Verify problem ownership
    problem = (
        db.query(Problem)
        .filter(Problem.id == problem_id, Problem.user_id == current_user)
        .first()
    )
    if not problem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")

    try:
        result = await orchestration.analyze_problem(
            user_id=current_user,
            problem_id=problem_id,
        )
        return result
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except Exception as e:
        logger = logging.getLogger(__name__)
        logger.exception("Analysis pipeline failed")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"AI analysis failed: {str(e)}",
        )


# ============================================
# Solutions
# ============================================

@router.post("/problems/{problem_id}/solutions", response_model=SolutionResponse, status_code=status.HTTP_201_CREATED)
def create_solution(
    problem_id: UUID,
    solution_in: SolutionCreate,
    current_user: CurrentUser,
    db: DbSession,
):
    problem = (
        db.query(Problem)
        .filter(Problem.id == problem_id, Problem.user_id == current_user)
        .first()
    )
    if not problem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")

    db_solution = Solution(
        **solution_in.model_dump(),
        user_id=current_user,
    )
    db.add(db_solution)
    db.commit()
    db.refresh(db_solution)
    return db_solution


@router.get("/problems/{problem_id}/solutions", response_model=List[SolutionResponse])
def list_solutions(
    problem_id: UUID,
    current_user: CurrentUser,
    db: DbSession,
):
    problem = (
        db.query(Problem)
        .filter(Problem.id == problem_id, Problem.user_id == current_user)
        .first()
    )
    if not problem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")

    return (
        db.query(Solution)
        .filter(Solution.problem_id == problem_id, Solution.user_id == current_user)
        .order_by(Solution.created_at.desc())
        .all()
    )


# ============================================
# Analytics
# ============================================

@router.get("/analytics", response_model=dict)
def get_analytics(
    current_user: CurrentUser,
    db: DbSession,
):
    total_problems = db.query(Problem).filter(Problem.user_id == current_user).count()
    total_analyses = (
        db.query(ProblemAnalysis)
        .filter(ProblemAnalysis.user_id == current_user)
        .count()
    )
    total_solutions = (
        db.query(Solution)
        .filter(Solution.user_id == current_user)
        .count()
    )
    ai_solutions = (
        db.query(Solution)
        .filter(Solution.user_id == current_user, Solution.is_ai_generated == True)
        .count()
    )
    independent_solutions = (
        db.query(Solution)
        .filter(Solution.user_id == current_user, Solution.is_ai_generated == False)
        .count()
    )

    # Learning stats
    total_records = db.query(LearningRecord).filter(LearningRecord.user_id == current_user).count()
    solved_independently = (
        db.query(LearningRecord)
        .filter(LearningRecord.user_id == current_user, LearningRecord.status == "solved_independently")
        .count()
    )

    # Problems by difficulty
    difficulty_rows = (
        db.query(Problem.difficulty, func.count(Problem.id))
        .filter(Problem.user_id == current_user)
        .group_by(Problem.difficulty)
        .all()
    )
    difficulty_distribution = {row[0] or "unknown": row[1] for row in difficulty_rows}

    # Problems by platform
    platform_rows = (
        db.query(Problem.platform, func.count(Problem.id))
        .filter(Problem.user_id == current_user)
        .group_by(Problem.platform)
        .all()
    )
    platform_distribution = {row[0] or "unknown": row[1] for row in platform_rows}

    # Solutions by approach type
    approach_rows = (
        db.query(Solution.approach_type, func.count(Solution.id))
        .filter(Solution.user_id == current_user)
        .group_by(Solution.approach_type)
        .all()
    )
    approach_distribution = {row[0]: row[1] for row in approach_rows}

    success_rate = (
        round((solved_independently / total_records) * 100, 1)
        if total_records > 0
        else 0
    )

    return {
        "total_problems": total_problems,
        "total_analyses": total_analyses,
        "total_solutions": total_solutions,
        "ai_generated_solutions": ai_solutions,
        "independent_solutions": independent_solutions,
        "total_learning_records": total_records,
        "solved_independently": solved_independently,
        "success_rate": success_rate,
        "difficulty_distribution": difficulty_distribution,
        "platform_distribution": platform_distribution,
        "approach_distribution": approach_distribution,
    }


@router.get("/analytics/patterns", response_model=dict)
def get_pattern_analytics(
    current_user: CurrentUser,
    db: DbSession,
):
    from app.models import Pattern, ProblemPattern

    # Patterns used by user's problems
    rows = (
        db.query(Pattern.name, Pattern.category, func.count(ProblemPattern.problem_id))
        .join(ProblemPattern, Pattern.id == ProblemPattern.pattern_id)
        .join(Problem, Problem.id == ProblemPattern.problem_id)
        .filter(Problem.user_id == current_user)
        .group_by(Pattern.name, Pattern.category)
        .order_by(func.count(ProblemPattern.problem_id).desc())
        .all()
    )

    patterns = [
        {"name": r[0], "category": r[1], "problem_count": r[2]}
        for r in rows
    ]

    return {"patterns": patterns}


@router.get("/analytics/progress", response_model=list)
def get_progress_analytics(
    current_user: CurrentUser,
    db: DbSession,
):
    # Learning records over time (last 30 days)
    from datetime import datetime, timedelta
    from sqlalchemy import func

    thirty_days_ago = datetime.now() - timedelta(days=30)

    rows = (
        db.query(
            func.date(LearningRecord.created_at).label("date"),
            func.count(LearningRecord.id).label("count"),
        )
        .filter(LearningRecord.user_id == current_user)
        .filter(LearningRecord.created_at >= thirty_days_ago)
        .group_by(func.date(LearningRecord.created_at))
        .order_by(func.date(LearningRecord.created_at))
        .all()
    )

    return [{"date": str(r[0]), "count": r[1]} for r in rows]


# ============================================
# Learning Records
# ============================================

@router.post("/learning-records", response_model=LearningRecordResponse, status_code=status.HTTP_201_CREATED)
def create_learning_record(
    record_in: LearningRecordCreate,
    current_user: CurrentUser,
    db: DbSession,
):
    # Verify problem ownership
    problem = (
        db.query(Problem)
        .filter(Problem.id == record_in.problem_id, Problem.user_id == current_user)
        .first()
    )
    if not problem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")

    # Upsert: unique constraint on (user_id, problem_id)
    existing = (
        db.query(LearningRecord)
        .filter(LearningRecord.user_id == current_user, LearningRecord.problem_id == record_in.problem_id)
        .first()
    )
    if existing:
        for field, value in record_in.model_dump(exclude_unset=True).items():
            setattr(existing, field, value)
        db.commit()
        db.refresh(existing)
        return existing

    db_record = LearningRecord(**record_in.model_dump(), user_id=current_user)
    db.add(db_record)
    db.commit()
    db.refresh(db_record)
    return db_record


@router.get("/learning-records", response_model=List[LearningRecordResponse])
def list_learning_records(
    current_user: CurrentUser,
    db: DbSession,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
):
    return (
        db.query(LearningRecord)
        .filter(LearningRecord.user_id == current_user)
        .order_by(desc(LearningRecord.updated_at))
        .offset(skip)
        .limit(limit)
        .all()
    )
