import logging
from typing import Any, Dict, List, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.api.deps import DbSession, CurrentUser
from app.models import Problem, ProblemAnalysis, Solution, LearningRecord, Profile
from app.providers.manager import ProviderManager
from app.services.orchestration import OrchestrationService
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
        # Auto-create profile on first authenticated request
        profile = Profile(id=current_user)
        db.add(profile)
        db.commit()
        db.refresh(profile)
    return {"id": str(profile.id), "email": None, "full_name": profile.full_name}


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
