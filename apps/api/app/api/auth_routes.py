"""Authentication, ephemeral demo provisioning, session revocation & GDPR/DPDP rights routes."""

import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func

from app.api.deps import CurrentUser, DbSession
from app.core.auth import (
    create_access_token,
    create_refresh_token,
    get_password_hash,
    revoke_token,
    verify_password,
    verify_refresh_token,
)
from app.models import (
    LearningRecord,
    PlatformConnection,
    Problem,
    ProblemAnalysis,
    Profile,
    Solution,
)

router = APIRouter(prefix="/auth", tags=["authentication"])

_DUMMY_BCRYPT_HASH = get_password_hash("dia-constant-time-dummy-secret")
_optional_bearer = HTTPBearer(auto_error=False)


class UserRegister(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=72)
    full_name: str | None = None


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=72)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(..., min_length=16, max_length=2048)


class PrivacyUpdateRequest(BaseModel):
    portfolio_public: Optional[bool] = None
    allow_cloud_compiler: Optional[bool] = None
    onboarding_completed: Optional[bool] = None


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str | None = None
    token_type: str = "bearer"
    user_id: str
    email: str
    full_name: str | None = None


class UserResponse(BaseModel):
    id: str
    email: str
    full_name: str | None = None
    created_at: str
    portfolio_public: bool = True
    allow_cloud_compiler: bool = True
    onboarding_completed_at: str | None = None
    is_demo: bool = False


def _seed_starter_problem_for_user(db: DbSession, user_id: Any) -> None:
    """Seed one starter problem with pre-built Brute->Better->Optimal + VisualTrace for instant exploration."""
    starter = Problem(
        user_id=user_id,
        title="11. Container With Most Water (Starter Walkthrough)",
        platform="leetcode",
        problem_url="https://leetcode.com/problems/container-with-most-water/",
        description=(
            "You are given an integer array height of length n. There are n vertical lines drawn such that "
            "the two endpoints of the i-th line are (i, 0) and (i, height[i]). Find two lines that together "
            "with the x-axis form a container, such that the container contains the most water."
        ),
        difficulty="medium",
        tags=["two-pointers", "greedy", "array"],
    )
    db.add(starter)
    db.flush()

    starter_analysis = ProblemAnalysis(
        problem_id=starter.id,
        user_id=user_id,
        model="dia-starter-curated",
        provider="dia",
        prompt_version="v4",
        analysis={
            "objective": "Maximize min(height[L], height[R]) * (R - L) over pairs 0 <= L < R < n.",
            "detected_pattern": "Two Pointers (Converging Boundary Pruning)",
            "brute_force": {
                "approach": "Try every pair (i, j) with nested loops.",
                "time_complexity": "O(n^2)",
                "space_complexity": "O(1)",
                "python_code": (
                    "def max_area(height: list[int]) -> int:\n"
                    "    best = 0\n"
                    "    n = len(height)\n"
                    "    for i in range(n):\n"
                    "        for j in range(i + 1, n):\n"
                    "            best = max(best, min(height[i], height[j]) * (j - i))\n"
                    "    return best\n"
                ),
            },
            "better": {
                "approach": "Sort (height, index) descending and track running min/max index bounds.",
                "time_complexity": "O(n log n)",
                "space_complexity": "O(n)",
                "python_code": (
                    "def max_area(height: list[int]) -> int:\n"
                    "    bars = sorted(((h, i) for i, h in enumerate(height)), reverse=True)\n"
                    "    lo, hi, best = len(height), -1, 0\n"
                    "    for h, idx in bars:\n"
                    "        lo = min(lo, idx)\n"
                    "        hi = max(hi, idx)\n"
                    "        best = max(best, h * max(idx - lo, hi - idx))\n"
                    "    return best\n"
                ),
            },
            "optimal": {
                "approach": "Start widest at L=0, R=n-1 and advance only the shorter boundary inward.",
                "time_complexity": "O(n)",
                "space_complexity": "O(1)",
                "python_code": (
                    "def max_area(height: list[int]) -> int:\n"
                    "    l, r = 0, len(height) - 1\n"
                    "    best = 0\n"
                    "    while l < r:\n"
                    "        best = max(best, min(height[l], height[r]) * (r - l))\n"
                    "        if height[l] < height[r]:\n"
                    "            l += 1\n"
                    "        else:\n"
                    "            r -= 1\n"
                    "    return best\n"
                ),
                "cpp_code": (
                    "#include <algorithm>\n#include <vector>\nusing namespace std;\n"
                    "int maxArea(vector<int>& h) {\n"
                    "    int l = 0, r = (int)h.size() - 1, best = 0;\n"
                    "    while (l < r) {\n"
                    "        best = max(best, min(h[l], h[r]) * (r - l));\n"
                    "        if (h[l] < h[r]) ++l; else --r;\n"
                    "    }\n    return best;\n}\n"
                ),
                "rust_code": (
                    "pub fn max_area(h: &[i32]) -> i32 {\n"
                    "    let (mut l, mut r, mut best) = (0usize, h.len() - 1, 0);\n"
                    "    while l < r {\n"
                    "        best = best.max(h[l].min(h[r]) * (r - l) as i32);\n"
                    "        if h[l] < h[r] { l += 1; } else { r -= 1; }\n"
                    "    }\n    best\n}\n"
                ),
            },
        },
    )
    db.add(starter_analysis)


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(user_in: UserRegister, db: DbSession) -> Any:
    """Register a new user with email and password (>= 8 chars)."""
    normalized_email = user_in.email.strip().lower()
    existing = db.query(Profile).filter(func.lower(Profile.email) == normalized_email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered",
        )

    hashed_password = get_password_hash(user_in.password)
    new_user = Profile(
        email=normalized_email,
        password_hash=hashed_password,
        full_name=user_in.full_name.strip() if user_in.full_name else None,
        portfolio_public=True,
        allow_cloud_compiler=True,
        is_demo=False,
    )
    db.add(new_user)
    db.flush()
    _seed_starter_problem_for_user(db, new_user.id)
    db.commit()
    db.refresh(new_user)

    claims = {"sub": str(new_user.id), "email": new_user.email}
    return TokenResponse(
        access_token=create_access_token(data=claims),
        refresh_token=create_refresh_token(data=claims),
        user_id=str(new_user.id),
        email=new_user.email,
        full_name=new_user.full_name,
    )


@router.post("/login", response_model=TokenResponse)
async def login(user_in: UserLogin, db: DbSession) -> Any:
    """Login with email and password, returns JWT access + refresh tokens."""
    normalized_email = user_in.email.strip().lower()
    user = db.query(Profile).filter(func.lower(Profile.email) == normalized_email).first()
    if not user:
        verify_password(user_in.password, _DUMMY_BCRYPT_HASH)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
        )

    if not verify_password(user_in.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
        )

    claims = {"sub": str(user.id), "email": user.email}
    return TokenResponse(
        access_token=create_access_token(data=claims),
        refresh_token=create_refresh_token(data=claims),
        user_id=str(user.id),
        email=user.email,
        full_name=user.full_name,
    )


@router.post("/demo-session", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def create_ephemeral_demo_session(db: DbSession) -> Any:
    """Provision an isolated ephemeral demo user per visitor (no shared mutable state)."""
    slug = secrets.token_hex(6)
    demo_email = f"demo_{slug}@demo.dia.local"
    demo_user = Profile(
        email=demo_email,
        password_hash=get_password_hash(secrets.token_urlsafe(24)),
        full_name="DIA Arena Explorer",
        portfolio_public=False,
        allow_cloud_compiler=True,
        is_demo=True,
    )
    db.add(demo_user)
    db.flush()
    _seed_starter_problem_for_user(db, demo_user.id)
    db.commit()
    db.refresh(demo_user)

    claims = {"sub": str(demo_user.id), "email": demo_user.email}
    return TokenResponse(
        access_token=create_access_token(data=claims, expires_delta=timedelta(hours=12)),
        refresh_token=None,
        user_id=str(demo_user.id),
        email=demo_user.email,
        full_name=demo_user.full_name,
    )


@router.post("/refresh", response_model=TokenResponse)
async def refresh_session(payload: RefreshRequest, db: DbSession) -> Any:
    """Rotate refresh token cleanly for web/mobile sessions."""
    decoded = verify_refresh_token(payload.refresh_token)
    if not decoded or not decoded.get("sub"):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired refresh token")
    user = db.query(Profile).filter(Profile.id == decoded["sub"]).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    revoke_token(payload.refresh_token)
    claims = {"sub": str(user.id), "email": user.email}
    return TokenResponse(
        access_token=create_access_token(data=claims),
        refresh_token=create_refresh_token(data=claims),
        user_id=str(user.id),
        email=user.email,
        full_name=user.full_name,
    )


@router.post("/logout", status_code=status.HTTP_200_OK)
async def logout(creds: Optional[HTTPAuthorizationCredentials] = Depends(_optional_bearer)) -> dict:
    """Revoke active Bearer JWT on logout."""
    if creds and creds.credentials:
        revoke_token(creds.credentials)
    return {"message": "Successfully logged out and session token revoked"}


@router.get("/me", response_model=UserResponse)
async def get_current_user_info(current_user: CurrentUser, db: DbSession) -> Any:
    """Get current authenticated user info and privacy settings."""
    user = db.query(Profile).filter(Profile.id == current_user).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return UserResponse(
        id=str(user.id),
        email=user.email,
        full_name=user.full_name,
        created_at=user.created_at.isoformat() if user.created_at else "",
        portfolio_public=getattr(user, "portfolio_public", True),
        allow_cloud_compiler=getattr(user, "allow_cloud_compiler", True),
        onboarding_completed_at=user.onboarding_completed_at.isoformat() if getattr(user, "onboarding_completed_at", None) else None,
        is_demo=getattr(user, "is_demo", False),
    )


@router.patch("/privacy", response_model=UserResponse)
async def update_privacy_settings(payload: PrivacyUpdateRequest, current_user: CurrentUser, db: DbSession) -> Any:
    """Update user privacy toggles and onboarding completion timestamp."""
    user = db.query(Profile).filter(Profile.id == current_user).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if payload.portfolio_public is not None:
        user.portfolio_public = payload.portfolio_public
    if payload.allow_cloud_compiler is not None:
        user.allow_cloud_compiler = payload.allow_cloud_compiler
    if payload.onboarding_completed is True and not user.onboarding_completed_at:
        user.onboarding_completed_at = datetime.now(timezone.utc)
    elif payload.onboarding_completed is False:
        user.onboarding_completed_at = None
    db.commit()
    db.refresh(user)
    return UserResponse(
        id=str(user.id),
        email=user.email,
        full_name=user.full_name,
        created_at=user.created_at.isoformat() if user.created_at else "",
        portfolio_public=getattr(user, "portfolio_public", True),
        allow_cloud_compiler=getattr(user, "allow_cloud_compiler", True),
        onboarding_completed_at=user.onboarding_completed_at.isoformat() if getattr(user, "onboarding_completed_at", None) else None,
        is_demo=getattr(user, "is_demo", False),
    )


@router.get("/export", response_model=dict)
async def export_user_data(current_user: CurrentUser, db: DbSession) -> Any:
    """GDPR / DPDP Data Portability: Export all user-owned DIA records cleanly."""
    user = db.query(Profile).filter(Profile.id == current_user).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    problems = db.query(Problem).filter(Problem.user_id == current_user).all()
    analyses = db.query(ProblemAnalysis).filter(ProblemAnalysis.user_id == current_user).all()
    solutions = db.query(Solution).filter(Solution.user_id == current_user).all()
    records = db.query(LearningRecord).filter(LearningRecord.user_id == current_user).all()
    connections = db.query(PlatformConnection).filter(PlatformConnection.user_id == current_user).all()

    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "profile": {
            "id": str(user.id),
            "email": user.email,
            "full_name": user.full_name,
            "portfolio_public": getattr(user, "portfolio_public", True),
            "allow_cloud_compiler": getattr(user, "allow_cloud_compiler", True),
            "created_at": user.created_at.isoformat() if user.created_at else None,
        },
        "problems": [
            {
                "id": str(p.id),
                "title": p.title,
                "platform": p.platform,
                "problem_url": p.problem_url,
                "difficulty": p.difficulty,
                "tags": p.tags,
                "created_at": p.created_at.isoformat() if p.created_at else None,
            }
            for p in problems
        ],
        "analyses": [
            {
                "id": str(a.id),
                "problem_id": str(a.problem_id),
                "model": a.model,
                "provider": a.provider,
                "analysis": a.analysis,
                "created_at": a.created_at.isoformat() if a.created_at else None,
            }
            for a in analyses
        ],
        "solutions": [
            {
                "id": str(s.id),
                "problem_id": str(s.problem_id),
                "approach_type": s.approach_type,
                "language": s.language,
                "source_code": s.source_code,
                "time_complexity": s.time_complexity,
                "space_complexity": s.space_complexity,
                "created_at": s.created_at.isoformat() if s.created_at else None,
            }
            for s in solutions
        ],
        "learning_records": [
            {
                "id": str(r.id),
                "problem_id": str(r.problem_id),
                "status": r.status,
                "confidence_rating": r.confidence_rating,
                "hint_count": r.hint_count,
                "user_notes": r.user_notes,
                "external_verified": r.external_verified,
                "next_revision_at": r.next_revision_at.isoformat() if r.next_revision_at else None,
            }
            for r in records
        ],
        "platform_connections": [
            {
                "platform": c.platform,
                "handle": c.handle,
                "is_verified": c.is_verified,
                "verified_at": c.verified_at.isoformat() if c.verified_at else None,
            }
            for c in connections
        ],
    }


@router.delete("/me", status_code=status.HTTP_200_OK)
async def delete_current_account(
    current_user: CurrentUser,
    db: DbSession,
    creds: Optional[HTTPAuthorizationCredentials] = Depends(_optional_bearer),
) -> Any:
    """Right to Erasure: Permanently delete user profile and all cascaded study records."""
    user = db.query(Profile).filter(Profile.id == current_user).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    db.delete(user)
    db.commit()
    if creds and creds.credentials:
        revoke_token(creds.credentials)
    return {"deleted": True, "message": "Account and all associated records permanently deleted."}
