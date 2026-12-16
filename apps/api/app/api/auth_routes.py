"""Authentication, ephemeral demo provisioning, session revocation & GDPR/DPDP rights routes."""

import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from fastapi import APIRouter, Body, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, EmailStr, Field, field_validator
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
from app.core.rate_limit import limiter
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
_COMMON_WEAK_PASSWORDS = {
    "password",
    "password1",
    "password123",
    "12345678",
    "123456789",
    "1234567890",
    "qwerty123",
    "admin123",
    "letmein123",
    "welcome123",
    "iloveyou",
    "abc12345",
}


class UserRegister(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=72)
    full_name: str | None = None

    @field_validator("password")
    @classmethod
    def validate_password_strength(cls, v: str) -> str:
        if v.strip().lower() in _COMMON_WEAK_PASSWORDS:
            raise ValueError("Password is too common. Choose a stronger passphrase.")
        has_letter = any(c.isalpha() for c in v)
        has_digit = any(c.isdigit() for c in v)
        has_special = any(not c.isalnum() for c in v)
        if not (has_letter and has_digit and (has_special or len(v) >= 12)):
            raise ValueError(
                "Password must include letters, numbers, and either a symbol or at least 12 characters."
            )
        return v


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=72)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(..., min_length=16, max_length=2048)


class LogoutRequest(BaseModel):
    refresh_token: Optional[str] = Field(default=None, max_length=2048)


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
    allow_cloud_compiler: bool = False
    onboarding_completed_at: str | None = None
    is_demo: bool = False


def _seed_starter_problem_for_user(db: DbSession, user_id: Any) -> None:
    """Seed one starter problem with v2 Brute->Better->Optimal analysis, Solutions, and VisualTrace."""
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
        constraints=["2 <= height.length <= 10^5", "0 <= height[i] <= 10^4"],
        examples=[{"input": "height = [1,8,6,2,5,4,8,3,7]", "output": "49"}],
        tags=["two-pointers", "greedy", "array"],
    )
    db.add(starter)
    db.flush()

    brute_py = (
        "def max_area(height: list[int]) -> int:\n"
        "    best = 0\n"
        "    n = len(height)\n"
        "    for i in range(n):\n"
        "        for j in range(i + 1, n):\n"
        "            best = max(best, min(height[i], height[j]) * (j - i))\n"
        "    return best\n"
    )
    brute_cpp = (
        "#include <algorithm>\n#include <vector>\nusing namespace std;\n"
        "int maxArea(vector<int>& h) {\n"
        "    int best = 0, n = (int)h.size();\n"
        "    for (int i = 0; i < n; ++i) {\n"
        "        for (int j = i + 1; j < n; ++j) {\n"
        "            best = max(best, min(h[i], h[j]) * (j - i));\n"
        "        }\n"
        "    }\n"
        "    return best;\n"
        "}\n"
    )
    brute_rust = (
        "pub fn max_area(h: &[i32]) -> i32 {\n"
        "    let mut best = 0;\n"
        "    for i in 0..h.len() {\n"
        "        for j in (i + 1)..h.len() {\n"
        "            best = best.max(h[i].min(h[j]) * (j - i) as i32);\n"
        "        }\n"
        "    }\n"
        "    best\n"
        "}\n"
    )

    better_py = (
        "def max_area(height: list[int]) -> int:\n"
        "    bars = sorted(((h, i) for i, h in enumerate(height)), reverse=True)\n"
        "    lo, hi, best = len(height), -1, 0\n"
        "    for h, idx in bars:\n"
        "        lo = min(lo, idx)\n"
        "        hi = max(hi, idx)\n"
        "        best = max(best, h * max(idx - lo, hi - idx))\n"
        "    return best\n"
    )
    better_cpp = (
        "#include <algorithm>\n#include <utility>\n#include <vector>\nusing namespace std;\n"
        "int maxArea(vector<int>& h) {\n"
        "    vector<pair<int, int>> bars;\n"
        "    for (int i = 0; i < (int)h.size(); ++i) bars.push_back({h[i], i});\n"
        "    sort(bars.rbegin(), bars.rend());\n"
        "    int lo = (int)h.size(), hi = -1, best = 0;\n"
        "    for (auto& [val, idx] : bars) {\n"
        "        lo = min(lo, idx);\n"
        "        hi = max(hi, idx);\n"
        "        best = max(best, val * max(idx - lo, hi - idx));\n"
        "    }\n"
        "    return best;\n"
        "}\n"
    )
    better_rust = (
        "pub fn max_area(h: &[i32]) -> i32 {\n"
        "    let mut bars: Vec<(i32, usize)> = h.iter().enumerate().map(|(i, &v)| (v, i)).collect();\n"
        "    bars.sort_by(|a, b| b.0.cmp(&a.0));\n"
        "    let (mut lo, mut hi, mut best) = (h.len() as isize, -1isize, 0);\n"
        "    for (val, idx) in bars {\n"
        "        let idx_i = idx as isize;\n"
        "        lo = lo.min(idx_i);\n"
        "        hi = hi.max(idx_i);\n"
        "        best = best.max(val * (idx_i - lo).max(hi - idx_i) as i32);\n"
        "    }\n"
        "    best\n"
        "}\n"
    )

    optimal_py = (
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
    )
    optimal_cpp = (
        "#include <algorithm>\n#include <vector>\nusing namespace std;\n"
        "int maxArea(vector<int>& h) {\n"
        "    int l = 0, r = (int)h.size() - 1, best = 0;\n"
        "    while (l < r) {\n"
        "        best = max(best, min(h[l], h[r]) * (r - l));\n"
        "        if (h[l] < h[r]) ++l; else --r;\n"
        "    }\n"
        "    return best;\n"
        "}\n"
    )
    optimal_rust = (
        "pub fn max_area(h: &[i32]) -> i32 {\n"
        "    let (mut l, mut r, mut best) = (0usize, h.len() - 1, 0);\n"
        "    while l < r {\n"
        "        best = best.max(h[l].min(h[r]) * (r - l) as i32);\n"
        "        if h[l] < h[r] { l += 1; } else { r -= 1; }\n"
        "    }\n"
        "    best\n"
        "}\n"
    )

    starter_analysis = ProblemAnalysis(
        problem_id=starter.id,
        user_id=user_id,
        model="dia-starter-curated",
        provider="dia",
        prompt_version="v4",
        analysis={
            "problem_analysis": {
                "objective": "Maximize min(height[L], height[R]) * (R - L) over pairs 0 <= L < R < n.",
                "inputs": "Integer array height of length n",
                "outputs": "Maximum water area integer",
                "constraints": ["2 <= height.length <= 10^5", "0 <= height[i] <= 10^4"],
                "edge_cases": [
                    "Array of length 2 (only one container possible)",
                    "All elements equal height",
                    "Strictly ascending or descending heights",
                ],
                "observations": [
                    "Water height is strictly capped by the shorter wall min(height[L], height[R]).",
                    "Starting widest (L=0, R=n-1) and advancing only the shorter boundary never discards the true optimum.",
                ],
                "difficulty_assessment": "medium",
            },
            "pattern_detection": {
                "primary_pattern": "Two Pointers",
                "secondary_patterns": ["Greedy"],
                "candidate_algorithms": ["Converging Two Pointers", "Greedy Boundary Pruning"],
                "data_structures": ["Two Index Pointers (O(1) space)"],
                "confidence_score": 0.98,
                "reasoning": (
                    "Starting pointers at both boundaries maximizes initial width and greedily prunes "
                    "every weaker pair anchored at the shorter vertical line."
                ),
            },
            "approaches": [
                {
                    "approach_type": "brute_force",
                    "description": "Try every pair (i, j) with nested loops.",
                    "algorithm_steps": [
                        "Iterate i from 0 to n - 1",
                        "Iterate j from i + 1 to n - 1",
                        "Update best = max(best, min(height[i], height[j]) * (j - i))",
                    ],
                    "time_complexity": "O(n^2)",
                    "space_complexity": "O(1)",
                    "trade_offs": "Simple baseline, but exceeds time limits for n = 10^5.",
                },
                {
                    "approach_type": "optimized",
                    "description": "Sort (height, index) descending and track running min/max index span.",
                    "algorithm_steps": [
                        "Pair each bar with its index and sort descending by height",
                        "Maintain running minimum and maximum indices seen so far",
                        "Compute candidate area using furthest previously seen bar",
                    ],
                    "time_complexity": "O(n log n)",
                    "space_complexity": "O(n)",
                    "trade_offs": "Avoids quadratic blowup, at the cost of sorting and extra memory.",
                },
                {
                    "approach_type": "optimal",
                    "description": "Start widest at L=0, R=n-1 and advance only the shorter boundary inward.",
                    "algorithm_steps": [
                        "Initialize l = 0 and r = len(height) - 1",
                        "Compute area = min(height[l], height[r]) * (r - l) and update best",
                        "If height[l] < height[r], increment l; otherwise decrement r",
                    ],
                    "time_complexity": "O(n)",
                    "space_complexity": "O(1)",
                    "trade_offs": "Single linear scan with constant memory.",
                },
            ],
            "complexity": {
                "time_complexity": "O(n) — each pointer moves inward at most n - 1 times total.",
                "space_complexity": "O(1) — only two index pointers and a running maximum.",
                "constraint_compatibility": "O(n) runs in ~10^5 operations for n <= 10^5, avoiding O(n^2) TLE.",
                "trade_offs": "Zero auxiliary allocation compared to sorting.",
            },
            "explanation": {
                "algorithm_explanation": (
                    "Place pointers at index 0 and n - 1 for maximum width. Area is capped by "
                    "min(height[l], height[r]); advancing the shorter boundary is the only move "
                    "that can possibly uncover a taller wall and beat the current best."
                ),
                "dry_run": (
                    "height = [1, 8, 6, 2, 5, 4, 8, 3, 7]\n"
                    "Step 1: l=0 (1), r=8 (7) -> min(1,7)*8 = 8 -> l++\n"
                    "Step 2: l=1 (8), r=8 (7) -> min(8,7)*7 = 49 (best!) -> r--\n"
                    "Step 3: l=1 (8), r=7 (3) -> min(8,3)*6 = 18 -> r--\n"
                    "Step 4: l=1 (8), r=6 (8) -> min(8,8)*5 = 40 -> r-- ... max = 49"
                ),
                "optimization_reasoning": "Each step eliminates an entire row/column of provably smaller containers.",
                "correctness_reasoning": "No discarded pair can exceed the area already recorded for its shorter boundary.",
            },
            "recommendations": {
                "related_problems": ["42. Trapping Rain Water", "167. Two Sum II", "15. 3Sum"],
                "revision_tasks": ["Prove why moving the taller pointer cannot improve area"],
                "next_objectives": ["Monotonic Stack", "Sliding Window"],
            },
            "visual_trace": {
                "visualizer_type": "array",
                "pattern_name": "Two Pointers (Converging Boundary Pruning)",
                "input_summary": "height = [1, 8, 6, 2, 5, 4, 8, 3, 7]",
                "array_elements": ["1", "8", "6", "2", "5", "4", "8", "3", "7"],
                "steps": [
                    {
                        "step": 1,
                        "title": "Initialize Widest Container",
                        "narration": "Start at L=0 (h=1) and R=8 (h=7). Area = min(1, 7) * 8 = 8. Left wall is shorter, so advance L.",
                        "pointers": {"l": 0, "r": 8},
                        "highlight_indices": [0, 8],
                        "window_range": [0, 8],
                        "formula": "min(1, 7) * (8 - 0) = 8",
                        "auxiliary_state": {"best": 8, "action": "Move l -> 1"},
                    },
                    {
                        "step": 2,
                        "title": "Peak Container Found",
                        "narration": "At L=1 (h=8) and R=8 (h=7), Area = min(8, 7) * 7 = 49. Right wall is shorter, so decrement R.",
                        "pointers": {"l": 1, "r": 8},
                        "highlight_indices": [1, 8],
                        "window_range": [1, 8],
                        "formula": "min(8, 7) * (8 - 1) = 49",
                        "auxiliary_state": {"best": 49, "action": "Move r -> 7"},
                    },
                    {
                        "step": 3,
                        "title": "Skip Shorter Right Wall",
                        "narration": "At L=1 (h=8) and R=7 (h=3), Area = 3 * 6 = 18 < 49. Right wall is shorter, decrement R.",
                        "pointers": {"l": 1, "r": 7},
                        "highlight_indices": [1, 7],
                        "window_range": [1, 7],
                        "formula": "min(8, 3) * (7 - 1) = 18",
                        "auxiliary_state": {"best": 49, "action": "Move r -> 6"},
                    },
                    {
                        "step": 4,
                        "title": "Tall Twin Walls (Narrower Span)",
                        "narration": "At L=1 (h=8) and R=6 (h=8), Area = 8 * 5 = 40. Best remains 49 in O(n) single pass.",
                        "pointers": {"l": 1, "r": 6},
                        "highlight_indices": [1, 6],
                        "window_range": [1, 6],
                        "formula": "min(8, 8) * (6 - 1) = 40",
                        "auxiliary_state": {"best": 49, "action": "Converges to 49"},
                    },
                ],
            },
        },
    )
    db.add(starter_analysis)

    starter_solutions = [
        ("brute_force", "python", brute_py, "Check every pair (i, j).", "O(n^2)", "O(1)"),
        ("brute_force", "cpp", brute_cpp, "Check every pair (i, j).", "O(n^2)", "O(1)"),
        ("brute_force", "rust", brute_rust, "Check every pair (i, j).", "O(n^2)", "O(1)"),
        ("optimized", "python", better_py, "Sort bars descending and track widest index span.", "O(n log n)", "O(n)"),
        ("optimized", "cpp", better_cpp, "Sort bars descending and track widest index span.", "O(n log n)", "O(n)"),
        ("optimized", "rust", better_rust, "Sort bars descending and track widest index span.", "O(n log n)", "O(n)"),
        ("optimal", "python", optimal_py, "Converging two pointers pruning the shorter boundary.", "O(n)", "O(1)"),
        ("optimal", "cpp", optimal_cpp, "Converging two pointers pruning the shorter boundary.", "O(n)", "O(1)"),
        ("optimal", "rust", optimal_rust, "Converging two pointers pruning the shorter boundary.", "O(n)", "O(1)"),
    ]
    for approach_type, lang, code, expl, t_comp, s_comp in starter_solutions:
        db.add(
            Solution(
                problem_id=starter.id,
                user_id=user_id,
                approach_type=approach_type,
                language=lang,
                source_code=code,
                explanation=expl,
                time_complexity=t_comp,
                space_complexity=s_comp,
                is_ai_generated=False,
            )
        )


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit("20/minute")
async def register(request: Request, user_in: UserRegister, db: DbSession) -> Any:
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
        allow_cloud_compiler=False,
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
@limiter.limit("20/minute")
async def login(request: Request, user_in: UserLogin, db: DbSession) -> Any:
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
@limiter.limit("20/minute")
async def create_ephemeral_demo_session(request: Request, db: DbSession) -> Any:
    """Provision an isolated ephemeral demo user per visitor (no shared mutable state)."""
    slug = secrets.token_hex(6)
    demo_email = f"demo_{slug}@demo.dia.local"
    demo_user = Profile(
        email=demo_email,
        password_hash=get_password_hash(secrets.token_urlsafe(24)),
        full_name="DIA Arena Explorer",
        portfolio_public=False,
        allow_cloud_compiler=False,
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
@limiter.limit("20/minute")
async def refresh_session(request: Request, payload: RefreshRequest, db: DbSession) -> Any:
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
async def logout(
    payload: Optional[LogoutRequest] = Body(default=None),
    creds: Optional[HTTPAuthorizationCredentials] = Depends(_optional_bearer),
) -> dict:
    """Revoke active Bearer access JWT and optional refresh token on logout."""
    if creds and creds.credentials:
        revoke_token(creds.credentials)
    if payload and payload.refresh_token:
        revoke_token(payload.refresh_token)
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
        allow_cloud_compiler=getattr(user, "allow_cloud_compiler", False),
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
        allow_cloud_compiler=getattr(user, "allow_cloud_compiler", False),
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
            "allow_cloud_compiler": getattr(user, "allow_cloud_compiler", False),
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
