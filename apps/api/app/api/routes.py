import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import desc, func, or_

from app.api.deps import DbSession, CurrentUser
from app.models import Problem, ProblemAnalysis, Solution, LearningRecord, Profile
from app.providers.base import LLMError
from app.providers.manager import ProviderManager
from app.services.orchestration import OrchestrationService
from app.api.auth_routes import router as auth_router
from app.api.platform_routes import router as platform_router
from app.api.oauth_routes import router as oauth_router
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

# Include auth, oauth, and platform routes
router.include_router(auth_router)
router.include_router(oauth_router)
router.include_router(platform_router)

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
    force: bool = Query(False, description="Force re-analysis even if cached analysis exists"),
    orchestration: OrchestrationService = Depends(get_orchestration),
):
    """Run the full AI analysis pipeline for a problem.

    Steps: Problem Analyzer → Pattern Detector → Solution Generator →
    (Complexity Analyzer || Learning Recommender) → Explanation Generator.

    All results are persisted to the database and cached unless force=True.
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
            force_refresh=force,
        )
        return result
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except LLMError as e:
        logger = logging.getLogger(__name__)
        logger.warning("LLM provider failure during analysis: %s", e)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"AI provider unavailable ({e.provider}): {str(e)}",
        )
    except Exception:
        logger = logging.getLogger(__name__)
        logger.exception("Analysis pipeline failed")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI analysis failed due to an internal processing error. Please retry.",
        )


class VisualizeRequest(BaseModel):
    custom_input: Optional[str] = None
    force: bool = False


@router.post(
    "/problems/{problem_id}/visualize",
    response_model=Dict[str, Any],
    status_code=status.HTTP_200_OK,
)
async def visualize_problem_algorithm(
    problem_id: UUID,
    payload: VisualizeRequest,
    current_user: CurrentUser,
    db: DbSession,
    orchestration: OrchestrationService = Depends(get_orchestration),
):
    """Generate or fetch an interactive step-by-step VisualTrace simulation for a problem."""
    problem = (
        db.query(Problem)
        .filter(Problem.id == problem_id, Problem.user_id == current_user)
        .first()
    )
    if not problem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")

    try:
        return await orchestration.generate_visual_trace(
            user_id=current_user,
            problem_id=problem_id,
            custom_input=payload.custom_input,
            force_refresh=payload.force,
        )
    except LLMError as e:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"AI simulation unavailable ({e.provider}): {str(e)}",
        )
    except Exception:
        logger = logging.getLogger(__name__)
        logger.exception("Visual simulation failed")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Visual simulation failed. Please retry or adjust custom input.",
        )


@router.post(
    "/problems/{problem_id}/audio-explainer",
    response_model=Dict[str, Any],
    status_code=status.HTTP_200_OK,
)
async def generate_problem_audio_explainer(
    problem_id: UUID,
    current_user: CurrentUser,
    db: DbSession,
    force: bool = Query(False, description="Force regenerating the 2-speaker audio explainer"),
    orchestration: OrchestrationService = Depends(get_orchestration),
):
    """Generate or fetch a short 2-speaker NotebookLM-style neural TTS audio explainer synced to VisualTrace."""
    problem = (
        db.query(Problem)
        .filter(Problem.id == problem_id, Problem.user_id == current_user)
        .first()
    )
    if not problem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")

    try:
        return await orchestration.generate_audio_explainer(
            user_id=current_user,
            problem_id=problem_id,
            force_refresh=force,
        )
    except LLMError as e:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Audio explainer unavailable ({e.provider}): {str(e)}",
        )
    except Exception:
        logger = logging.getLogger(__name__)
        logger.exception("Audio explainer generation failed")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Audio explainer generation failed. Please retry.",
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
    externally_verified = (
        db.query(LearningRecord)
        .filter(LearningRecord.user_id == current_user, LearningRecord.external_verified == True)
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
        "externally_verified": externally_verified,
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
# Learning Records & Revisions
# ============================================

def _compute_next_revision(status_val: str, confidence: Optional[int], now: datetime) -> Optional[datetime]:
    """Compute spaced-repetition next_revision_at when not explicitly provided."""
    if status_val == "not_attempted":
        return None
    if status_val == "needs_revision" or (confidence is not None and confidence <= 2):
        return now + timedelta(days=1)
    if status_val == "solved_with_hints" or confidence == 3:
        return now + timedelta(days=3)
    if confidence == 4:
        return now + timedelta(days=7)
    if status_val == "solved_independently" and confidence == 5:
        return now + timedelta(days=14)
    return now + timedelta(days=5)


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

    now = datetime.now(timezone.utc)
    payload = record_in.model_dump()
    if payload.get("status") == "solved_independently" and "independent_attempt" not in record_in.model_fields_set:
        payload["independent_attempt"] = True
    if not payload.get("last_attempted_at") and payload.get("status") != "not_attempted":
        payload["last_attempted_at"] = now
    if not payload.get("next_revision_at"):
        payload["next_revision_at"] = _compute_next_revision(
            payload.get("status", "not_attempted"),
            payload.get("confidence_rating"),
            now,
        )

    # Upsert: unique constraint on (user_id, problem_id)
    existing = (
        db.query(LearningRecord)
        .filter(LearningRecord.user_id == current_user, LearningRecord.problem_id == record_in.problem_id)
        .first()
    )
    if existing:
        for field, value in payload.items():
            setattr(existing, field, value)
        db.commit()
        db.refresh(existing)
        return existing

    db_record = LearningRecord(**payload, user_id=current_user)
    db.add(db_record)
    db.commit()
    db.refresh(db_record)
    return db_record


@router.get("/problems/{problem_id}/learning-record", response_model=Optional[LearningRecordResponse])
def get_problem_learning_record(
    problem_id: UUID,
    current_user: CurrentUser,
    db: DbSession,
):
    return (
        db.query(LearningRecord)
        .filter(LearningRecord.user_id == current_user, LearningRecord.problem_id == problem_id)
        .first()
    )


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


@router.get("/revisions", response_model=List[Dict[str, Any]])
def list_revisions(
    current_user: CurrentUser,
    db: DbSession,
    include_upcoming: bool = Query(True, description="Include upcoming scheduled revisions as well as due ones"),
):
    """List problems scheduled or due for spaced-repetition revision."""
    now = datetime.now(timezone.utc)
    query = (
        db.query(LearningRecord, Problem)
        .join(Problem, Problem.id == LearningRecord.problem_id)
        .filter(LearningRecord.user_id == current_user)
    )
    if include_upcoming:
        query = query.filter(
            or_(
                LearningRecord.status == "needs_revision",
                LearningRecord.next_revision_at.isnot(None),
            )
        )
    else:
        query = query.filter(
            or_(
                LearningRecord.status == "needs_revision",
                LearningRecord.next_revision_at <= now,
            )
        )

    rows = query.order_by(LearningRecord.next_revision_at.asc().nullsfirst()).all()
    results = []
    for rec, prob in rows:
        is_due = rec.status == "needs_revision" or (
            rec.next_revision_at is not None and rec.next_revision_at <= now
        )
        results.append(
            {
                "id": str(rec.id),
                "problem_id": str(prob.id),
                "problem_title": prob.title,
                "platform": prob.platform,
                "difficulty": prob.difficulty,
                "status": rec.status,
                "confidence_rating": rec.confidence_rating,
                "hint_count": rec.hint_count,
                "user_notes": rec.user_notes,
                "last_attempted_at": rec.last_attempted_at.isoformat() if rec.last_attempted_at else None,
                "next_revision_at": rec.next_revision_at.isoformat() if rec.next_revision_at else None,
                "is_due": is_due,
            }
        )
    return results
