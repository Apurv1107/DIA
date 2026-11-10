"""API routes for problem URL ingestion from supported platforms."""
from typing import Optional
from fastapi import APIRouter, HTTPException, status, Depends
from pydantic import BaseModel, HttpUrl
from app.api.deps import DbSession, CurrentUser
from app.ingestion.platform_detector import detect_platform, is_supported_platform
from app.ingestion.leetcode import fetch_problem as fetch_leetcode, is_leetcode_url
from app.ingestion.codechef import fetch_problem as fetch_codechef, is_codechef_url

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
    constraints: list
    examples: list
    tags: list
    problem_url: str
    fetched: bool


@router.post("/url", response_model=ProblemURLResponse)
async def ingest_problem_url(
    request: ProblemURLRequest,
    current_user: CurrentUser,
    db: DbSession,
):
    """Ingest a problem from a supported platform URL.

    Currently supports:
    - LeetCode (leetcode.com, leetcode.cn)
    - CodeChef (codechef.com, codechef.in)

    The problem data is fetched from the public page and returned for the user
    to review and save. No data is automatically saved to the database.
    """
    url = str(request.problem_url)

    if not is_supported_platform(url):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported platform. Currently supported: LeetCode, CodeChef.",
        )

    platform_info = detect_platform(url)
    platform = platform_info.platform

    # Fetch problem data
    fetched = False
    title = None
    description = None
    difficulty = None
    constraints = []
    examples = []
    tags = []

    try:
        if is_leetcode_url(url):
            data = await fetch_leetcode(url)
            if data:
                fetched = True
                title = data.get("title")
                description = data.get("description")
                difficulty = data.get("difficulty")
                constraints = data.get("constraints", [])
                examples = data.get("examples", [])
                tags = data.get("tags", [])
        elif is_codechef_url(url):
            data = await fetch_codechef(url)
            if data:
                fetched = True
                title = data.get("title")
                description = data.get("description")
                difficulty = data.get("difficulty")
                constraints = data.get("constraints", [])
                examples = data.get("examples", [])
                tags = data.get("tags", [])
    except Exception as e:
        # Fetch failure is not fatal - return platform info with fetched=False
        import logging
        logger = logging.getLogger(__name__)
        logger.warning(f"Failed to fetch problem from {url}: {e}")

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
        problem_url=url,
        fetched=fetched,
    )
