"""Codeforces official API integration.

Uses Codeforces official public REST endpoints:
- https://codeforces.com/api/problemset.problems (metadata, ratings, tags, catalog search)
- https://codeforces.com/api/user.info (handle lookup, rating, rank, bio/name verification)
- https://codeforces.com/api/user.status (official AC submission verification)

Respects Codeforces ToS and never attempts to bypass anti-bot challenges on HTML pages.
"""

import logging
import re
import time
from typing import Any, Dict, List, Optional, Tuple
import httpx

from app.ingestion.platform_detector import detect_platform

logger = logging.getLogger(__name__)

_SAFE_HANDLE_RE = re.compile(r"^[A-Za-z0-9_.-]{1,64}$")

CF_API_BASE = "https://codeforces.com/api"

# In-memory problemset cache (15-minute TTL) to avoid re-downloading 9,000+ problems per request
_CF_CACHE: Dict[str, Any] = {
    "timestamp": 0.0,
    "problems_by_key": {},  # (contestId, index) -> dict
    "problems_list": [],
}
_CF_CACHE_TTL = 900.0


def parse_codeforces_identifier(url_or_id: str) -> Optional[Tuple[int, str]]:
    """Extract (contestId, index) from a Codeforces URL or ID like '4A' / '1900B1'."""
    s = url_or_id.strip()
    m1 = re.search(r"/problemset/problem/(\d+)/([A-Za-z0-9]+)", s, re.IGNORECASE)
    m2 = re.search(r"/(?:contest|gym)/(\d+)/problem/([A-Za-z0-9]+)", s, re.IGNORECASE)
    match = m1 or m2
    if match:
        return int(match.group(1)), match.group(2).upper()

    m_id = re.match(r"^(\d+)([A-Za-z][A-Za-z0-9]*)$", s)
    if m_id:
        return int(m_id.group(1)), m_id.group(2).upper()

    return None


def rating_to_difficulty(rating: Optional[int]) -> str:
    if rating is None:
        return "medium"
    if rating <= 1100:
        return "easy"
    if rating <= 1700:
        return "medium"
    return "hard"


async def _ensure_problemset_loaded() -> List[Dict[str, Any]]:
    now = time.time()
    if _CF_CACHE["problems_list"] and (now - _CF_CACHE["timestamp"]) < _CF_CACHE_TTL:
        return _CF_CACHE["problems_list"]

    try:
        async with httpx.AsyncClient(timeout=25, follow_redirects=False, headers={"User-Agent": "DIA/1.0"}) as client:
            resp = await client.get(f"{CF_API_BASE}/problemset.problems")
        if resp.status_code != 200:
            logger.warning("Codeforces problemset.problems returned %s", resp.status_code)
            return _CF_CACHE["problems_list"]
        payload = resp.json()
        if payload.get("status") != "OK":
            return _CF_CACHE["problems_list"]

        problems = payload.get("result", {}).get("problems", [])
        by_key = {}
        for p in problems:
            cid = p.get("contestId")
            idx = str(p.get("index", "")).upper()
            if cid is not None and idx:
                by_key[(int(cid), idx)] = p

        _CF_CACHE["problems_list"] = problems
        _CF_CACHE["problems_by_key"] = by_key
        _CF_CACHE["timestamp"] = now
        return problems
    except Exception as e:
        logger.warning("Codeforces problemset fetch failed: %s", e)
        return _CF_CACHE["problems_list"]


async def fetch_problem(url: str) -> Optional[Dict[str, Any]]:
    """Fetch problem metadata from the official Codeforces API."""
    if url.strip().lower().startswith(("http://", "https://")) and detect_platform(url).platform != "codeforces":
        return None
    parsed = parse_codeforces_identifier(url)
    if not parsed:
        return None
    contest_id, index = parsed

    await _ensure_problemset_loaded()
    prob = _CF_CACHE["problems_by_key"].get((contest_id, index))
    if not prob:
        return None

    name = prob.get("name", f"Problem {contest_id}{index}")
    rating = prob.get("rating")
    tags = prob.get("tags", [])
    difficulty = rating_to_difficulty(rating)

    rating_str = f"Codeforces Rating: {rating}" if rating else "Codeforces Rating: Unrated"
    description = (
        f"Codeforces Problem {contest_id}{index} — {name}\n"
        f"{rating_str}\n"
        f"Topics: {', '.join(tags) if tags else 'General'}\n"
        f"Official Link: {url}\n\n"
        f"Note: Codeforces's public REST API provides verified problem metadata, tags, and rating. "
        f"Paste the full problem statement & sample I/O from the official link above for deep statement-specific AI analysis."
    )

    return {
        "title": f"{contest_id}{index} - {name}",
        "platform": "codeforces",
        "problem_url": url,
        "description": description,
        "difficulty": difficulty,
        "constraints": [rating_str] if rating else [],
        "examples": [],
        "tags": tags,
        "company_tags": [],
        "rating": rating,
    }


async def search_catalog(
    search: str = "",
    difficulty: str = "",
    limit: int = 15,
) -> List[Dict[str, Any]]:
    """Browse/search Codeforces problems from cached official problemset."""
    problems = await _ensure_problemset_loaded()
    q = search.strip().lower()
    diff = difficulty.strip().lower()
    results = []

    for p in problems:
        cid = p.get("contestId")
        idx = p.get("index")
        name = p.get("name", "")
        rating = p.get("rating")
        tags = p.get("tags", [])
        if not cid or not idx or not rating:
            continue

        mapped_diff = rating_to_difficulty(rating)
        if diff and diff != "all" and mapped_diff != diff:
            continue
        if q:
            haystack = f"{cid}{idx} {name} {' '.join(tags)}".lower()
            if q not in haystack:
                continue

        results.append(
            {
                "platform": "codeforces",
                "problem_identifier": f"{cid}{idx}",
                "title": f"{cid}{idx} - {name}",
                "difficulty": mapped_diff,
                "rating": rating,
                "tags": tags[:5],
                "company_tags": [],
                "problem_url": f"https://codeforces.com/problemset/problem/{cid}/{idx}",
            }
        )
        if len(results) >= limit:
            break

    return results


async def fetch_user_profile(handle: str) -> Optional[Dict[str, Any]]:
    """Fetch Codeforces user profile via official user.info API."""
    clean = handle.strip()
    if not _SAFE_HANDLE_RE.fullmatch(clean):
        return None
    try:
        async with httpx.AsyncClient(timeout=15, follow_redirects=False, headers={"User-Agent": "DIA/1.0"}) as client:
            resp = await client.get(f"{CF_API_BASE}/user.info", params={"handles": clean})
        if resp.status_code != 200:
            return None
        data = resp.json()
        if data.get("status") != "OK" or not data.get("result"):
            return None
        u = data["result"][0]
        return {
            "handle": u.get("handle", clean),
            "rating": u.get("rating"),
            "max_rating": u.get("maxRating"),
            "rank": u.get("rank"),
            "avatar": u.get("titlePhoto"),
            "bio_text": f"{u.get('firstName', '')} {u.get('lastName', '')} {u.get('organization', '')}".strip(),
        }
    except Exception as e:
        logger.warning("Codeforces user.info failed for %s: %s", clean, e)
        return None


async def check_user_solved_problem(
    handle: str,
    problem_url: Optional[str],
    problem_title: str,
) -> Optional[Dict[str, Any]]:
    """Verify via Codeforces user.status API whether `handle` got Verdict OK on the problem."""
    parsed = parse_codeforces_identifier(problem_url or "") if problem_url else None
    if not parsed:
        # Try parsing leading '4A - ...' from title
        m_title = re.match(r"^(\d+)([A-Za-z][A-Za-z0-9]*)\s*[-:]", problem_title.strip())
        if m_title:
            parsed = (int(m_title.group(1)), m_title.group(2).upper())

    try:
        async with httpx.AsyncClient(timeout=20, follow_redirects=False, headers={"User-Agent": "DIA/1.0"}) as client:
            resp = await client.get(
                f"{CF_API_BASE}/user.status",
                params={"handle": handle.strip(), "from": 1, "count": 250},
            )
        if resp.status_code != 200:
            return None
        data = resp.json()
        if data.get("status") != "OK":
            return None

        clean_title = re.sub(r"^\d+[A-Za-z0-9]*\s*[-:]\s*", "", problem_title).strip().lower()

        for sub in data.get("result", []):
            if sub.get("verdict") != "OK":
                continue
            prob = sub.get("problem", {})
            sub_cid = prob.get("contestId")
            sub_idx = str(prob.get("index", "")).upper()
            sub_name = str(prob.get("name", "")).strip().lower()

            matched = False
            if parsed and sub_cid == parsed[0] and sub_idx == parsed[1]:
                matched = True
            elif clean_title and sub_name == clean_title:
                matched = True

            if matched:
                return {
                    "verified": True,
                    "platform": "codeforces",
                    "handle": handle.strip(),
                    "submission_id": str(sub.get("id", "")),
                    "language": sub.get("programmingLanguage"),
                    "runtime_ms": sub.get("timeConsumedMillis"),
                    "memory_bytes": sub.get("memoryConsumedBytes"),
                    "submitted_at": sub.get("creationTimeSeconds"),
                }
        return None
    except Exception as e:
        logger.warning("Codeforces user.status check failed: %s", e)
        return None


def is_codeforces_url(url: str) -> bool:
    return detect_platform(url).platform == "codeforces"
