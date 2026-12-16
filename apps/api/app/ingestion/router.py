"""API routes for problem URL ingestion & multi-platform problem catalog."""

import asyncio
import logging
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, HTTPException, Query, Request, status
from pydantic import BaseModel, Field, HttpUrl

from app.api.deps import DbSession, CurrentUser
from app.core.rate_limit import limiter
from app.ingestion.platform_detector import detect_platform, is_supported_platform
from app.ingestion.leetcode import (
    fetch_problem as fetch_leetcode,
    is_leetcode_url,
    search_catalog as search_leetcode_catalog,
)
from app.ingestion.codechef import (
    fetch_problem as fetch_codechef,
    is_codechef_url,
    search_catalog as search_codechef_catalog,
)
from app.ingestion.codeforces import (
    fetch_problem as fetch_codeforces,
    is_codeforces_url,
    search_catalog as search_codeforces_catalog,
)
from app.ingestion.gfg import (
    fetch_problem as fetch_gfg,
    is_gfg_url,
    search_catalog as search_gfg_catalog,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/ingest", tags=["ingestion"])


class ProblemURLRequest(BaseModel):
    problem_url: HttpUrl


class ProblemURLResponse(BaseModel):
    platform: str
    confidence: float
    problem_identifier: Optional[str]
    title: Optional[str]
    description: Optional[str]
    difficulty: Optional[str]
    constraints: list = Field(default_factory=list)
    examples: list = Field(default_factory=list)
    tags: list = Field(default_factory=list)
    company_tags: list = Field(default_factory=list)
    rating: Optional[int] = None
    problem_url: str
    fetched: bool


@router.post("/url", response_model=ProblemURLResponse)
@limiter.limit("20/minute")
async def ingest_problem_url(
    request: Request,
    payload: ProblemURLRequest,
    current_user: CurrentUser,
    db: DbSession,
):
    """Ingest a problem from a supported platform URL.

    Supported platforms:
    - LeetCode (leetcode.com, leetcode.cn)
    - CodeChef (codechef.com, codechef.in)
    - Codeforces (codeforces.com)
    - GeeksforGeeks (geeksforgeeks.org, practice.geeksforgeeks.org)
    """
    url = str(payload.problem_url)

    if not is_supported_platform(url):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported platform. Supported platforms: LeetCode, CodeChef, Codeforces, GeeksforGeeks.",
        )

    platform_info = detect_platform(url)
    platform = platform_info.platform

    fetched = False
    title = None
    description = None
    difficulty = None
    constraints: list = []
    examples: list = []
    tags: list = []
    company_tags: list = []
    rating: Optional[int] = None
    canonical_url = url

    try:
        data = None
        if is_leetcode_url(url):
            data = await fetch_leetcode(url)
        elif is_codechef_url(url):
            data = await fetch_codechef(url)
        elif is_codeforces_url(url):
            data = await fetch_codeforces(url)
        elif is_gfg_url(url):
            data = await fetch_gfg(url)

        if data:
            fetched = True
            title = data.get("title")
            description = data.get("description")
            difficulty = data.get("difficulty")
            constraints = data.get("constraints", [])
            examples = data.get("examples", [])
            tags = data.get("tags", [])
            company_tags = data.get("company_tags", [])
            rating = data.get("rating")
            canonical_url = data.get("problem_url") or url
    except Exception as e:
        logger.warning("Failed to fetch problem from %s: %s", url, e)

    return ProblemURLResponse(
        platform=platform,
        confidence=platform_info.confidence,
        problem_identifier=platform_info.problem_identifier,
        title=title,
        description=description,
        difficulty=difficulty,
        constraints=constraints,
        examples=examples,
        tags=tags,
        company_tags=company_tags,
        rating=rating,
        problem_url=canonical_url,
        fetched=fetched,
    )


@router.get("/catalog", response_model=List[Dict[str, Any]])
@limiter.limit("20/minute")
async def browse_problem_catalog(
    request: Request,
    current_user: CurrentUser,
    platform: str = Query("all", description="all | leetcode | codeforces | codechef | gfg"),
    search: str = Query("", description="Keyword or tag filter"),
    difficulty: str = Query("all", description="all | easy | medium | hard"),
    limit: int = Query(16, ge=1, le=50),
):
    """Browse & search live competitive programming problems across all 4 platforms."""
    plat = platform.strip().lower()
    diff = "" if difficulty.strip().lower() == "all" else difficulty.strip().lower()

    if plat == "leetcode":
        return await search_leetcode_catalog(search=search, difficulty=diff, limit=limit)
    if plat == "codeforces":
        return await search_codeforces_catalog(search=search, difficulty=diff, limit=limit)
    if plat == "codechef":
        return await search_codechef_catalog(search=search, difficulty=diff, limit=limit)
    if plat == "gfg":
        return await search_gfg_catalog(search=search, difficulty=diff, limit=limit)

    per_plat = max(3, limit // 4)
    lc_res, cf_res, cc_res, gfg_res = await asyncio.gather(
        search_leetcode_catalog(search=search, difficulty=diff, limit=per_plat),
        search_codeforces_catalog(search=search, difficulty=diff, limit=per_plat),
        search_codechef_catalog(search=search, difficulty=diff, limit=per_plat),
        search_gfg_catalog(search=search, difficulty=diff, limit=per_plat),
        return_exceptions=True,
    )

    merged: List[Dict[str, Any]] = []
    for batch in (lc_res, cf_res, gfg_res, cc_res):
        if isinstance(batch, list):
            merged.extend(batch)

    return merged[:limit]
