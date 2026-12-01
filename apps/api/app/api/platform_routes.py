"""Platform handle connection, ownership bio-token verification, and external AC sync."""

import secrets
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID
from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

from app.api.deps import DbSession, CurrentUser
from app.models import PlatformConnection, Problem, LearningRecord, Profile, Pattern, ProblemPattern
from sqlalchemy import func, desc
from app.ingestion.platform_detector import SUPPORTED_PLATFORMS
from app.ingestion.leetcode import (
    fetch_user_profile as fetch_lc_profile,
    check_user_solved_problem as check_lc_solved,
)
from app.ingestion.codeforces import (
    fetch_user_profile as fetch_cf_profile,
    check_user_solved_problem as check_cf_solved,
)
from app.ingestion.codechef import (
    fetch_user_profile as fetch_cc_profile,
    check_user_solved_problem as check_cc_solved,
)
from app.ingestion.gfg import fetch_user_profile as fetch_gfg_profile
from app.api.oauth_routes import auto_verify_coding_handles_via_socials, SOCIAL_PROVIDERS

router = APIRouter(tags=["platforms"])

VERIFICATION_INSTRUCTIONS = {
    "codeforces": "Use 1-Click Browser Sync, Codeforces OAuth, or temporarily place your token in Codeforces First Name.",
    "leetcode": "Use 1-Click Browser Sync, Connect GitHub/LinkedIn OAuth, or paste your token into LeetCode Summary.",
    "codechef": "Use 1-Click Browser Sync or link your GitHub/LinkedIn on CodeChef and click Connect GitHub/LinkedIn above.",
    "gfg": "Use 1-Click Browser Sync or Connect GitHub/LinkedIn OAuth to verify instantly.",
}


class ConnectPlatformRequest(BaseModel):
    platform: str = Field(..., description="leetcode | codeforces | codechef | gfg")
    handle: str = Field(..., min_length=1, max_length=120)


class PlatformConnectionResponse(BaseModel):
    id: str
    platform: str
    handle: str
    is_verified: bool
    verification_token: str
    instructions: str
    profile_metadata: Dict[str, Any]
    verified_at: Optional[str] = None
    last_synced_at: Optional[str] = None


def _serialize_conn(conn: PlatformConnection) -> PlatformConnectionResponse:
    return PlatformConnectionResponse(
        id=str(conn.id),
        platform=conn.platform,
        handle=conn.handle,
        is_verified=conn.is_verified,
        verification_token=conn.verification_token,
        instructions=VERIFICATION_INSTRUCTIONS.get(conn.platform, ""),
        profile_metadata=conn.profile_metadata or {},
        verified_at=conn.verified_at.isoformat() if conn.verified_at else None,
        last_synced_at=conn.last_synced_at.isoformat() if conn.last_synced_at else None,
    )


async def _fetch_live_platform_profile(platform: str, handle: str) -> Optional[Dict[str, Any]]:
    if platform == "codeforces":
        return await fetch_cf_profile(handle)
    if platform == "leetcode":
        return await fetch_lc_profile(handle)
    if platform == "codechef":
        return await fetch_cc_profile(handle)
    if platform == "gfg":
        return await fetch_gfg_profile(handle)
    return None


@router.get("/platforms/connections", response_model=List[PlatformConnectionResponse])
def list_platform_connections(current_user: CurrentUser, db: DbSession):
    rows = (
        db.query(PlatformConnection)
        .filter(
            PlatformConnection.user_id == current_user,
            PlatformConnection.platform.in_(SUPPORTED_PLATFORMS),
        )
        .order_by(PlatformConnection.platform.asc())
        .all()
    )
    return [_serialize_conn(r) for r in rows]


@router.post("/platforms/connections", response_model=PlatformConnectionResponse, status_code=status.HTTP_201_CREATED)
async def upsert_platform_connection(
    payload: ConnectPlatformRequest,
    current_user: CurrentUser,
    db: DbSession,
):
    platform = payload.platform.strip().lower()
    if platform not in SUPPORTED_PLATFORMS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported platform '{platform}'. Use one of: {', '.join(SUPPORTED_PLATFORMS)}",
        )

    handle = payload.handle.strip()
    live_prof = await _fetch_live_platform_profile(platform, handle)
    if live_prof is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Handle '{handle}' was not found on {platform}. Please check the spelling.",
        )

    # Strip large raw_html / bio_text before storing metadata
    stored_meta = {
        k: v
        for k, v in live_prof.items()
        if k not in ("bio_text", "raw_html") and v is not None
    }
    now = datetime.now(timezone.utc)

    existing = (
        db.query(PlatformConnection)
        .filter(
            PlatformConnection.user_id == current_user,
            PlatformConnection.platform == platform,
        )
        .first()
    )

    if existing:
        if existing.handle.lower() != handle.lower():
            existing.handle = live_prof.get("handle", handle)
            existing.is_verified = False
            existing.verified_at = None
            existing.verification_token = f"DIA-VERIFY-{secrets.token_hex(3).upper()}"
        elif existing.profile_metadata and existing.profile_metadata.get("verified_via"):
            stored_meta["verified_via"] = existing.profile_metadata["verified_via"]
        existing.profile_metadata = stored_meta
        existing.last_synced_at = now
        db.commit()
        auto_verify_coding_handles_via_socials(db, current_user)
        db.refresh(existing)
        return _serialize_conn(existing)

    token = f"DIA-VERIFY-{secrets.token_hex(3).upper()}"
    conn = PlatformConnection(
        user_id=current_user,
        platform=platform,
        handle=live_prof.get("handle", handle),
        is_verified=False,
        verification_token=token,
        profile_metadata=stored_meta,
        last_synced_at=now,
    )
    db.add(conn)
    db.commit()
    auto_verify_coding_handles_via_socials(db, current_user)
    db.refresh(conn)
    return _serialize_conn(conn)


@router.post("/platforms/connections/{platform}/verify", response_model=PlatformConnectionResponse)
async def verify_platform_ownership(
    platform: str,
    current_user: CurrentUser,
    db: DbSession,
):
    plat = platform.strip().lower()
    conn = (
        db.query(PlatformConnection)
        .filter(
            PlatformConnection.user_id == current_user,
            PlatformConnection.platform == plat,
        )
        .first()
    )
    if not conn:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No {plat} handle linked yet.",
        )

    live_prof = await _fetch_live_platform_profile(plat, conn.handle)
    if not live_prof:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Unable to fetch public profile for '{conn.handle}' on {plat}.",
        )

    now = datetime.now(timezone.utc)
    fresh_meta = {
        k: v
        for k, v in live_prof.items()
        if k not in ("bio_text", "raw_html") and v is not None
    }
    conn.profile_metadata = fresh_meta
    conn.last_synced_at = now
    db.commit()

    # 1. Try zero-bio Social OAuth Cross-Match first (GitHub / LinkedIn URL on coding profile)
    auto_verify_coding_handles_via_socials(db, current_user)
    db.refresh(conn)
    if conn.is_verified:
        return _serialize_conn(conn)

    # 2. Fallback: check bio token if user opted for manual token verification
    bio_text = live_prof.get("bio_text") or ""
    if conn.verification_token not in bio_text:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Could not auto-verify @{conn.handle} yet. Use '⚡ 1-Click Browser Sync' or 'Connect GitHub / LinkedIn' above for instant verification without editing your bio!"
            ),
        )

    fresh_meta["verified_via"] = "Profile Token"
    conn.is_verified = True
    conn.verified_at = now
    conn.profile_metadata = fresh_meta
    db.commit()
    db.refresh(conn)
    return _serialize_conn(conn)


@router.delete("/platforms/connections/{platform}", status_code=status.HTTP_204_NO_CONTENT)
def delete_platform_connection(
    platform: str,
    current_user: CurrentUser,
    db: DbSession,
):
    plat = platform.strip().lower()
    conn = (
        db.query(PlatformConnection)
        .filter(
            PlatformConnection.user_id == current_user,
            PlatformConnection.platform == plat,
        )
        .first()
    )
    if not conn:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Connection not found")
    db.delete(conn)
    db.commit()
    return None


@router.post("/problems/{problem_id}/verify-external", response_model=Dict[str, Any])
async def verify_problem_external_ac(
    problem_id: UUID,
    current_user: CurrentUser,
    db: DbSession,
):
    """Check whether the user's connected handle solved this problem on the origin platform."""
    problem = (
        db.query(Problem)
        .filter(Problem.id == problem_id, Problem.user_id == current_user)
        .first()
    )
    if not problem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")

    plat = (problem.platform or "").strip().lower()
    if plat == "geeksforgeeks":
        plat = "gfg"

    if plat not in SUPPORTED_PLATFORMS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This problem is not linked to a supported external platform (LeetCode, Codeforces, CodeChef, or GFG).",
        )

    conn = (
        db.query(PlatformConnection)
        .filter(
            PlatformConnection.user_id == current_user,
            PlatformConnection.platform == plat,
        )
        .first()
    )
    if not conn:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Connect your {plat} handle on the Platforms page first to verify Accepted submissions.",
        )

    proof: Optional[Dict[str, Any]] = None
    if plat == "codeforces":
        proof = await check_cf_solved(conn.handle, problem.problem_url, problem.title)
    elif plat == "leetcode":
        proof = await check_lc_solved(conn.handle, problem.problem_url, problem.title)
    elif plat == "codechef":
        proof = await check_cc_solved(conn.handle, problem.problem_url, problem.title)
    elif plat == "gfg":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "GeeksforGeeks does not expose a public per-problem submission API without browser login. "
                "Install the DIA Companion Chrome Extension (`apps/extension`) for automatic AC detection, or log your solve in the Learning Tracker."
            ),
        )

    if not proof:
        return {
            "verified": False,
            "platform": plat,
            "handle": conn.handle,
            "handle_ownership_verified": conn.is_verified,
            "message": (
                f"No recent Accepted submission found for '{problem.title}' on {plat} (@{conn.handle}). "
                f"Submit your solution on {plat} first, then click Verify Official AC again."
            ),
        }

    now = datetime.now(timezone.utc)
    proof["handle_ownership_verified"] = conn.is_verified

    record = (
        db.query(LearningRecord)
        .filter(
            LearningRecord.user_id == current_user,
            LearningRecord.problem_id == problem_id,
        )
        .first()
    )
    if record:
        record.external_verified = True
        record.external_submission_id = proof.get("submission_id")
        record.external_verified_at = now
        record.external_metadata = proof
        if record.status == "not_attempted":
            record.status = "solved_independently"
            record.independent_attempt = record.hint_count == 0
            record.last_attempted_at = now
    else:
        record = LearningRecord(
            user_id=current_user,
            problem_id=problem_id,
            status="solved_independently",
            independent_attempt=True,
            hint_count=0,
            confidence_rating=4,
            last_attempted_at=now,
            external_verified=True,
            external_submission_id=proof.get("submission_id"),
            external_verified_at=now,
            external_metadata=proof,
        )
        db.add(record)

    conn.last_synced_at = now
    db.commit()

    return {
        "verified": True,
        "platform": plat,
        "handle": conn.handle,
        "handle_ownership_verified": conn.is_verified,
        "proof": proof,
        "message": f"Verified Accepted (AC) submission on {plat} for @{conn.handle}!",
    }


class ExtensionAccountItem(BaseModel):
    platform: str
    handle: str


class ExtensionSyncRequest(BaseModel):
    accounts: List[ExtensionAccountItem]


class ExtensionAcSyncRequest(BaseModel):
    platform: str
    problem_title: str
    problem_url: Optional[str] = None
    submission_id: Optional[str] = None
    language: Optional[str] = None
    difficulty: Optional[str] = "medium"


@router.post("/platforms/extension-sync", response_model=List[PlatformConnectionResponse])
async def sync_accounts_from_browser_extension(
    payload: ExtensionSyncRequest,
    current_user: CurrentUser,
    db: DbSession,
):
    """One-click account link & ownership verification from the DIA Browser Companion."""
    now = datetime.now(timezone.utc)
    synced: List[PlatformConnection] = []

    for item in payload.accounts:
        plat = item.platform.strip().lower()
        handle = item.handle.strip()
        if plat not in SUPPORTED_PLATFORMS or not handle:
            continue

        live_prof = await _fetch_live_platform_profile(plat, handle) or {"handle": handle}
        stored_meta = {
            k: v
            for k, v in live_prof.items()
            if k not in ("bio_text", "raw_html") and v is not None
        }
        stored_meta["synced_via"] = "DIA 1-Click Browser Sync"
        stored_meta["verification_tier"] = "companion_extension"

        existing = (
            db.query(PlatformConnection)
            .filter(
                PlatformConnection.user_id == current_user,
                PlatformConnection.platform == plat,
            )
            .first()
        )
        if existing:
            same_handle = existing.handle.lower() == handle.lower()
            existing.handle = live_prof.get("handle", handle)
            if not same_handle:
                existing.is_verified = False
                existing.verified_at = None
            existing.last_synced_at = now
            existing.profile_metadata = stored_meta
            synced.append(existing)
        else:
            conn = PlatformConnection(
                user_id=current_user,
                platform=plat,
                handle=live_prof.get("handle", handle),
                is_verified=False,
                verification_token=f"DIA-VERIFY-{secrets.token_hex(3).upper()}",
                profile_metadata=stored_meta,
                last_synced_at=now,
            )
            db.add(conn)
            synced.append(conn)

    db.commit()
    auto_verify_coding_handles_via_socials(db, current_user)
    for c in synced:
        db.refresh(c)
    return [_serialize_conn(c) for c in synced]


@router.post("/platforms/extension-ac-sync", response_model=Dict[str, Any])
def sync_ac_submission_from_browser_extension(
    payload: ExtensionAcSyncRequest,
    current_user: CurrentUser,
    db: DbSession,
):
    """Automatically register an Accepted (AC) verdict detected on LeetCode, CodeChef, Codeforces, or GFG."""
    plat = payload.platform.strip().lower()
    if plat == "geeksforgeeks":
        plat = "gfg"
    if plat not in SUPPORTED_PLATFORMS:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported platform")

    now = datetime.now(timezone.utc)
    problem: Optional[Problem] = None
    if payload.problem_url:
        problem = (
            db.query(Problem)
            .filter(Problem.user_id == current_user, Problem.problem_url == payload.problem_url.strip())
            .first()
        )
    if not problem:
        problem = (
            db.query(Problem)
            .filter(Problem.user_id == current_user, Problem.title.ilike(payload.problem_title.strip()))
            .first()
        )
    if not problem:
        problem = Problem(
            user_id=current_user,
            title=payload.problem_title.strip(),
            platform=plat,
            problem_url=payload.problem_url.strip() if payload.problem_url else None,
            description=f"Auto-synced Accepted solve from {plat.upper()} via DIA Companion.",
            difficulty=(payload.difficulty or "medium").lower(),
        )
        db.add(problem)
        db.flush()

    proof = {
        "verified": False,
        "verification_tier": "companion_extension",
        "platform": plat,
        "submission_id": payload.submission_id or f"{plat}-companion-ac",
        "language": payload.language,
        "reported_via": "DIA Browser Companion",
    }

    record = (
        db.query(LearningRecord)
        .filter(LearningRecord.user_id == current_user, LearningRecord.problem_id == problem.id)
        .first()
    )
    if record:
        # Preserve official server-verified AC if already earned; otherwise record companion provenance only
        if not record.external_verified:
            record.external_submission_id = proof["submission_id"]
            record.external_metadata = {**(record.external_metadata or {}), **proof}
        if record.status == "not_attempted":
            record.status = "solved_independently"
            record.independent_attempt = True
            record.last_attempted_at = now
    else:
        record = LearningRecord(
            user_id=current_user,
            problem_id=problem.id,
            status="solved_independently",
            independent_attempt=True,
            hint_count=0,
            confidence_rating=4,
            last_attempted_at=now,
            external_verified=False,
            external_submission_id=proof["submission_id"],
            external_metadata=proof,
        )
        db.add(record)

    db.commit()
    return {
        "synced": True,
        "problem_id": str(problem.id),
        "platform": plat,
        "problem_title": problem.title,
    }


@router.get("/public/portfolio/{user_id}", response_model=Dict[str, Any])
def get_public_recruiter_portfolio(user_id: UUID, db: DbSession):
    """Public read-only Recruiter & Company Verified DSA Portfolio for a candidate."""
    profile = db.query(Profile).filter(Profile.id == user_id).first()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Portfolio not found")
    if not getattr(profile, "portfolio_public", True):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="This portfolio is set to private.")

    connections = (
        db.query(PlatformConnection)
        .filter(
            PlatformConnection.user_id == user_id,
            PlatformConnection.platform.in_(SUPPORTED_PLATFORMS),
        )
        .order_by(PlatformConnection.platform.asc())
        .all()
    )
    social_connections = (
        db.query(PlatformConnection)
        .filter(
            PlatformConnection.user_id == user_id,
            PlatformConnection.platform.in_(SOCIAL_PROVIDERS),
            PlatformConnection.is_verified == True,
        )
        .order_by(PlatformConnection.platform.asc())
        .all()
    )

    total_problems = db.query(Problem).filter(Problem.user_id == user_id).count()
    solved_independently = (
        db.query(LearningRecord)
        .filter(LearningRecord.user_id == user_id, LearningRecord.status == "solved_independently")
        .count()
    )
    externally_verified = (
        db.query(LearningRecord)
        .filter(LearningRecord.user_id == user_id, LearningRecord.external_verified == True)
        .count()
    )
    total_records = db.query(LearningRecord).filter(LearningRecord.user_id == user_id).count()
    independence_rate = (
        round((solved_independently / total_records) * 100, 1)
        if total_records > 0
        else 0.0
    )

    # Pattern mastery breakdown
    pattern_rows = (
        db.query(Pattern.name, Pattern.category, func.count(ProblemPattern.problem_id))
        .join(ProblemPattern, Pattern.id == ProblemPattern.pattern_id)
        .join(Problem, Problem.id == ProblemPattern.problem_id)
        .filter(Problem.user_id == user_id)
        .group_by(Pattern.name, Pattern.category)
        .order_by(func.count(ProblemPattern.problem_id).desc())
        .limit(12)
        .all()
    )

    # Verified & solved problem showcase (never expose private user_notes!)
    showcase_rows = (
        db.query(LearningRecord, Problem)
        .join(Problem, Problem.id == LearningRecord.problem_id)
        .filter(
            LearningRecord.user_id == user_id,
            LearningRecord.status.in_(["solved_independently", "solved_with_hints"]),
        )
        .order_by(desc(LearningRecord.external_verified), desc(LearningRecord.updated_at))
        .limit(25)
        .all()
    )

    display_name = profile.full_name or "DIA Learner"

    return {
        "user_id": str(profile.id),
        "display_name": display_name,
        "member_since": profile.created_at.isoformat() if profile.created_at else None,
        "summary": {
            "total_problems": total_problems,
            "solved_independently": solved_independently,
            "externally_verified_ac": externally_verified,
            "independence_rate": independence_rate,
            "connected_platforms_count": len(connections),
            "verified_handles_count": sum(1 for c in connections if c.is_verified),
        },
        "platforms": [
            {
                "platform": c.platform,
                "handle": c.handle,
                "is_verified": c.is_verified,
                "profile_metadata": c.profile_metadata or {},
                "verified_at": c.verified_at.isoformat() if c.verified_at else None,
            }
            for c in connections
        ],
        "social_identities": [
            {
                "provider": s.platform,
                "handle": s.handle,
                "profile_url": (s.profile_metadata or {}).get("profile_url"),
            }
            for s in social_connections
        ],
        "patterns": [
            {"name": r[0], "category": r[1], "problem_count": r[2]}
            for r in pattern_rows
        ],
        "verified_solves": [
            {
                "problem_title": prob.title,
                "platform": prob.platform,
                "problem_url": prob.problem_url,
                "difficulty": prob.difficulty,
                "tags": (prob.tags or [])[:4],
                "status": rec.status,
                "independent_attempt": rec.independent_attempt,
                "hint_count": rec.hint_count,
                "external_verified": rec.external_verified,
                "external_submission_id": rec.external_submission_id,
                "updated_at": rec.updated_at.isoformat() if rec.updated_at else None,
            }
            for rec, prob in showcase_rows
        ],
    }
