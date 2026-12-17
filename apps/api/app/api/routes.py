import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Request, status, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy import desc, func, or_

from app.api.deps import DbSession, CurrentUser
from app.core.config import settings
from app.core.rate_limit import limiter
from app.models import Problem, ProblemAnalysis, Solution, LearningRecord, Profile
from app.providers.base import LLMError, LLMProvider
from app.providers.gemini import GeminiProvider
from app.providers.groq import GroqProvider
from app.providers.openrouter import OpenRouterProvider
from app.providers.openai_compat import OpenAICompatibleProvider
from app.providers.manager import ProviderManager
from app.agents.schemas import Stage1StrategyOutput, Stage2SynthesisOutput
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
_logger = logging.getLogger(__name__)

CODE_REVIEW_SYSTEM_PROMPT = (
    "You are an expert DSA & competitive programming code reviewer. "
    "Analyze correctness, edge-case bugs, integer overflow, recursion limits, and worst-case "
    "time/space bottlenecks. Respond strictly with valid JSON."
)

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


def _build_byok_provider(request: Request) -> Optional[LLMProvider]:
    """Build a transient per-request LLM provider from BYOK headers without persisting or logging keys."""
    provider_raw = (request.headers.get("X-User-LLM-Provider") or "").strip().lower()
    api_key = (request.headers.get("X-User-LLM-Key") or "").strip()
    model = (request.headers.get("X-User-LLM-Model") or "").strip()

    if not provider_raw and not api_key:
        return None
    if not provider_raw or not (10 <= len(api_key) <= 256):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Valid X-User-LLM-Provider and X-User-LLM-Key headers are required for BYOK mode.",
        )

    if provider_raw == "groq":
        return GroqProvider(api_key=api_key, model=model or settings.GROQ_MODEL)
    if provider_raw == "gemini":
        return GeminiProvider(api_key=api_key, model=model or settings.GEMINI_MODEL)
    if provider_raw == "openrouter":
        return OpenRouterProvider(api_key=api_key, model=model or settings.OPENROUTER_MODEL)
    if provider_raw == "cerebras":
        default_cerebras = (settings.CEREBRAS_MODELS.split(",")[0].strip() if settings.CEREBRAS_MODELS else "llama-3.3-70b")
        return OpenAICompatibleProvider(
            provider_name="cerebras",
            base_url="https://api.cerebras.ai/v1",
            api_key=api_key,
            model=model or default_cerebras,
        )
    if provider_raw == "mistral":
        default_mistral = (settings.MISTRAL_MODELS.split(",")[0].strip() if settings.MISTRAL_MODELS else "mistral-small-latest")
        return OpenAICompatibleProvider(
            provider_name="mistral",
            base_url="https://api.mistral.ai/v1",
            api_key=api_key,
            model=model or default_mistral,
        )

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Unsupported X-User-LLM-Provider. Choose groq, gemini, openrouter, cerebras, or mistral.",
    )


# ============================================
# Auth / Me
# ============================================

@router.get("/me", response_model=dict)
async def get_current_user(current_user: CurrentUser, db: DbSession):
    profile = db.query(Profile).filter(Profile.id == current_user).first()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return {"id": str(profile.id), "email": profile.email, "full_name": profile.full_name}


@router.get("/ai/providers/status", response_model=Dict[str, Any])
def get_ai_providers_status(
    current_user: CurrentUser,
    pm: ProviderManager = Depends(get_provider_manager),
):
    """Return non-secret operational status across configured AI provider/model slots."""
    slots = pm.get_status()
    return {
        "slots": slots,
        "available_count": sum(1 for s in slots if s.get("available")),
        "total_count": len(slots),
    }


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

    payload = analysis_in.model_dump()
    payload["problem_id"] = problem_id
    db_analysis = ProblemAnalysis(
        **payload,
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
        .filter(ProblemAnalysis.problem_id == problem_id, ProblemAnalysis.user_id == current_user)
        .order_by(ProblemAnalysis.created_at.desc())
        .all()
    )


@router.post(
    "/problems/{problem_id}/analyze-full",
    response_model=Dict[str, Any],
    status_code=status.HTTP_200_OK,
)
@limiter.limit("15/minute")
async def analyze_problem_full(
    request: Request,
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

    provider_override = _build_byok_provider(request)

    try:
        result = await orchestration.analyze_problem(
            user_id=current_user,
            problem_id=problem_id,
            force_refresh=force,
            provider_override=provider_override,
        )
        return result
    except ValueError as e:
        _logger.warning("Analysis pipeline validation failure: %s", e)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid analysis request parameters.",
        )
    except LLMError as e:
        logger = logging.getLogger(__name__)
        logger.warning("LLM provider failure during analysis (%s): %s", e.provider, e)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI analysis provider is temporarily unavailable. Please retry in a few seconds.",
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
@limiter.limit("15/minute")
async def visualize_problem_algorithm(
    request: Request,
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

    provider_override = _build_byok_provider(request)

    try:
        return await orchestration.generate_visual_trace(
            user_id=current_user,
            problem_id=problem_id,
            custom_input=payload.custom_input,
            force_refresh=payload.force,
            provider_override=provider_override,
        )
    except LLMError as e:
        logging.getLogger(__name__).warning("Visual simulation LLM failure (%s): %s", e.provider, e)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI visual simulation provider is temporarily unavailable. Please retry.",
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
@limiter.limit("15/minute")
async def generate_problem_audio_explainer(
    request: Request,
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

    provider_override = _build_byok_provider(request)

    try:
        return await orchestration.generate_audio_explainer(
            user_id=current_user,
            problem_id=problem_id,
            force_refresh=force,
            provider_override=provider_override,
        )
    except LLMError as e:
        logging.getLogger(__name__).warning("Audio explainer LLM failure (%s): %s", e.provider, e)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Audio explainer provider is temporarily unavailable. Please retry.",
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

    payload = solution_in.model_dump()
    payload["problem_id"] = problem_id
    db_solution = Solution(
        **payload,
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
# User Code Quality & Bottleneck Review Agent
# ============================================

class CodeReviewRequest(BaseModel):
    language: str = "python"
    source_code: str
    notes: Optional[str] = None


def _static_code_review(language: str, source_code: str, problem_title: str) -> Dict[str, Any]:
    """Deterministic static complexity & bug-risk analyzer (instant offline/CI fallback)."""
    lines = source_code.splitlines()
    warnings: List[str] = []
    tips: List[str] = []

    nested_loops = 0
    for ln in lines:
        stripped = ln.strip()
        if any(stripped.startswith(k) for k in ("for ", "for(", "while ", "while(")):
            indent = len(ln) - len(ln.lstrip())
            if indent >= 4:
                nested_loops += 1

    if nested_loops > 0:
        warnings.append(f"Detected {nested_loops} nested loop header(s) — verify worst-case time complexity against N <= 10^5 constraints (TLE risk if O(N^2)).")
    if language.lower() in ("cpp", "c++", "java") and "int " in source_code and "long long" not in source_code and "long " not in source_code:
        warnings.append("Using 32-bit `int` only — consider `long long` / `long` for prefix sums, products, or distances > 2e9.")
    if language.lower() == "python" and "def " in source_code and source_code.count("(") > 3 and "setrecursionlimit" not in source_code and "while " not in source_code:
        tips.append("If this uses DFS/recursion on trees or graphs up to 10^5 nodes, remember `sys.setrecursionlimit(200000)` or switch to an explicit stack.")
    if ".sort(" in source_code or "sorted(" in source_code or "std::sort" in source_code:
        tips.append("Sorting dominates complexity at O(N log N) — ask whether a Hash Map, Bucket, or Two Pointers invariant achieves O(N).")
    if not warnings:
        warnings.append("No obvious nested-loop or 32-bit overflow patterns detected in quick static scan.")
    if not tips:
        tips.append("Test empty inputs, single-element arrays, negative numbers, and maximum constraint sizes in the Stress Test tab.")

    est_complexity = "O(N^2) candidate" if nested_loops > 0 else ("O(N log N) candidate" if ("sort(" in source_code or "heapq" in source_code) else "O(N) / O(1) candidate")
    return {
        "problem_title": problem_title,
        "language": language,
        "estimated_complexity": est_complexity,
        "tle_risk": "Medium/High" if nested_loops > 0 else "Low",
        "warnings": warnings,
        "optimization_tips": tips,
        "line_count": len(lines),
        "review_mode": "static-analyzer",
    }


@router.post("/problems/{problem_id}/review-code", response_model=Dict[str, Any])
@limiter.limit("15/minute")
async def review_user_code(
    request: Request,
    problem_id: UUID,
    payload: CodeReviewRequest,
    current_user: CurrentUser,
    db: DbSession,
):
    """Review the learner's own solution for complexity, TLE/MLE risk, edge cases, and bottleneck refactors."""
    if not payload.source_code.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="source_code cannot be empty")
    if len(payload.source_code.encode("utf-8")) > 65536:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="source_code exceeds 64KB limit")

    problem = (
        db.query(Problem)
        .filter(Problem.id == problem_id, Problem.user_id == current_user)
        .first()
    )
    if not problem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")

    provider_override = _build_byok_provider(request)

    review = _static_code_review(payload.language, payload.source_code, problem.title)
    if _provider_manager is not None or provider_override is not None:
        try:
            prompt = (
                f"{CODE_REVIEW_SYSTEM_PROMPT}\n\n"
                f"Review this {payload.language} solution for '{problem.title}'. "
                "Return compact JSON with keys: estimated_complexity (str), tle_risk (str), "
                "warnings (list[str] max 3), optimization_tips (list[str] max 3). "
                f"Code:\n{payload.source_code[:4000]}"
            )
            if _provider_manager is not None:
                llm_res = await _provider_manager.generate_with_fallback(
                    prompt=prompt,
                    tier="fast",
                    provider_override=provider_override,
                )
            else:
                llm_res = await provider_override.generate(prompt=prompt)  # type: ignore[union-attr]
            import json as _json
            from app.agents.json_utils import strip_llm_wrappers
            parsed = _json.loads(strip_llm_wrappers(llm_res.content))
            if isinstance(parsed, dict) and isinstance(parsed.get("warnings"), list):
                review.update({
                    "estimated_complexity": str(parsed.get("estimated_complexity", review["estimated_complexity"])),
                    "tle_risk": str(parsed.get("tle_risk", review["tle_risk"])),
                    "warnings": [str(x) for x in parsed.get("warnings", [])[:4]],
                    "optimization_tips": [str(x) for x in parsed.get("optimization_tips", [])[:4]],
                    "review_mode": f"ai-agent ({llm_res.provider})",
                })
        except Exception as exc:
            _logger.warning("AI Code Review provider generation failed: %s", exc, exc_info=True)
    return review


class LocalAnalysisImportRequest(BaseModel):
    stage1: Stage1StrategyOutput
    stage2: Stage2SynthesisOutput
    provider_name: str = Field(default="local-ollama", max_length=64)
    model_name: str = Field(default="local", max_length=128)


@router.post(
    "/problems/{problem_id}/analyses/import-local",
    response_model=Dict[str, Any],
    status_code=status.HTTP_200_OK,
)
@limiter.limit("20/minute")
async def import_local_problem_analysis(
    request: Request,
    problem_id: UUID,
    payload: LocalAnalysisImportRequest,
    current_user: CurrentUser,
    db: DbSession,
    orchestration: OrchestrationService = Depends(get_orchestration),
):
    """Persist structured problem analysis generated locally via Ollama or LM Studio on the user's machine."""
    problem = (
        db.query(Problem)
        .filter(Problem.id == problem_id, Problem.user_id == current_user)
        .first()
    )
    if not problem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")

    try:
        return await orchestration.persist_local_analysis(
            user_id=current_user,
            problem_id=problem_id,
            stage1=payload.stage1,
            stage2=payload.stage2,
            provider_name=payload.provider_name,
            model_name=payload.model_name,
        )
    except ValueError as exc:
        _logger.warning("Local analysis import validation error: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid local analysis payload.",
        )


# ============================================
# Learning Records & Revisions (Adaptive SM-2)
# ============================================

def compute_sm2_schedule(
    status_val: str,
    confidence: Optional[int],
    prev_sm2: Optional[Dict[str, Any]],
    now: datetime,
) -> Tuple[Optional[datetime], Dict[str, Any]]:
    """Adaptive SM-2 spaced-repetition scheduler tracking ease_factor, repetitions, and interval_days."""
    if status_val == "not_attempted":
        return None, {"ease_factor": 2.5, "repetitions": 0, "interval_days": 0}

    meta = dict(prev_sm2 or {})
    ef = float(meta.get("ease_factor", 2.5))
    reps = int(meta.get("repetitions", 0))
    interval = int(meta.get("interval_days", 0))

    # Map confidence (1..5) + status onto SM-2 quality score q in [1..5]
    q = confidence if confidence is not None else (2 if status_val == "needs_revision" else 4)
    if status_val == "needs_revision":
        q = min(q, 2)

    if q < 3:
        reps = 0
        interval = 1
    else:
        if reps == 0:
            interval = 1
        elif reps == 1:
            interval = 3 if q == 3 else 6
        else:
            interval = max(1, round(interval * ef))
        reps += 1

    ef = max(1.3, round(ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)), 2))
    return now + timedelta(days=interval), {
        "ease_factor": ef,
        "repetitions": reps,
        "interval_days": interval,
    }


def _compute_next_revision(status_val: str, confidence: Optional[int], now: datetime) -> Optional[datetime]:
    next_dt, _ = compute_sm2_schedule(status_val, confidence, None, now)
    return next_dt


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
    existing = (
        db.query(LearningRecord)
        .filter(LearningRecord.user_id == current_user, LearningRecord.problem_id == record_in.problem_id)
        .first()
    )
    prev_sm2 = (existing.external_metadata or {}).get("sm2") if existing else None
    computed_next, sm2_state = compute_sm2_schedule(
        payload.get("status", "not_attempted"),
        payload.get("confidence_rating"),
        prev_sm2,
        now,
    )
    if not payload.get("next_revision_at"):
        payload["next_revision_at"] = computed_next

    if existing:
        for field, value in payload.items():
            setattr(existing, field, value)
        existing.external_metadata = {**(existing.external_metadata or {}), "sm2": sm2_state}
        db.commit()
        db.refresh(existing)
        return existing

    db_record = LearningRecord(**payload, user_id=current_user, external_metadata={"sm2": sm2_state})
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
