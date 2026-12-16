"""GeeksforGeeks (GFG) Practice API integration.

Uses GFG's public practice JSON endpoints:
- https://practiceapi.geeksforgeeks.org/api/vr/problems/{slug}/ (problem statement, difficulty, tags)
- https://practiceapi.geeksforgeeks.org/api/vr/problems/?pageMode=explore (problem catalog with company tags)
"""

import html as _html
import logging
import re
from typing import Any, Dict, List, Optional
import httpx

from app.ingestion.platform_detector import detect_platform

logger = logging.getLogger(__name__)

_SAFE_HANDLE_RE = re.compile(r"^[A-Za-z0-9_.-]{1,64}$")

GFG_PRACTICE_API = "https://practiceapi.geeksforgeeks.org/api/vr/problems"


def extract_gfg_slug(url: str) -> Optional[str]:
    match = re.search(r"/problems/([a-z0-9-]+)", url.lower())
    return match.group(1) if match else None


def _normalize_difficulty(diff_raw: Optional[str]) -> str:
    if not diff_raw:
        return "medium"
    d = diff_raw.strip().lower()
    if d in ("school", "basic", "easy"):
        return "easy"
    if d == "hard":
        return "hard"
    return "medium"


def _html_to_text(html_text: str) -> str:
    if not html_text:
        return ""
    text = re.sub(r"<script.*?</script>", "", html_text, flags=re.IGNORECASE | re.DOTALL)
    text = re.sub(r"<style.*?</style>", "", text, flags=re.IGNORECASE | re.DOTALL)
    text = re.sub(r"<sup>(.*?)</sup>", r"^\1", text, flags=re.IGNORECASE | re.DOTALL)
    text = re.sub(r"<li[^>]*>", "\n- ", text, flags=re.IGNORECASE)
    text = re.sub(r"</(p|div|pre|ul|ol|h[1-6]|tr)>|<br\s*/?>", "\n", text, flags=re.IGNORECASE)
    text = re.sub(r"<[^>]+>", "", text)
    text = _html.unescape(text)
    text = re.sub(r"[ \t]+\n", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _extract_constraints(clean_text: str) -> List[str]:
    match = re.search(r"Constraints\s*:?\s*\n(.*?)(?:\n\n|\Z)", clean_text, flags=re.IGNORECASE | re.DOTALL)
    if not match:
        return []
    lines = [
        ln.lstrip("-•* ").strip()
        for ln in match.group(1).splitlines()
        if ln.strip() and not ln.strip().lower().startswith("company tags")
    ]
    return lines[:8]


async def fetch_problem(url: str) -> Optional[Dict[str, Any]]:
    """Fetch full problem details from GFG Practice JSON API."""
    if detect_platform(url).platform != "gfg":
        return None
    slug = extract_gfg_slug(url)
    if not slug:
        return None

    try:
        async with httpx.AsyncClient(timeout=20, follow_redirects=False, headers={"User-Agent": "Mozilla/5.0 (compatible; DIA/1.0)"}) as client:
            resp = await client.get(f"{GFG_PRACTICE_API}/{slug}/")
        if resp.status_code != 200:
            logger.warning("GFG API returned %s for %s", resp.status_code, slug)
            return None
        payload = resp.json()
        res = payload.get("results") or {}
        if not res or not res.get("problem_name"):
            return None

        title = res.get("problem_name", slug)
        raw_html = res.get("problem_question") or ""
        clean_desc = _html_to_text(raw_html) or title
        constraints = _extract_constraints(clean_desc)

        tags_obj = res.get("tags") or {}
        topic_tags = tags_obj.get("topic_tags") or []
        company_tags = tags_obj.get("company_tags") or []

        expected_tc = res.get("expected_time_complexity")
        expected_sc = res.get("expected_auxiliary_space")
        if expected_tc:
            constraints.append(f"Expected Time Complexity: {expected_tc}")
        if expected_sc:
            constraints.append(f"Expected Auxiliary Space: {expected_sc}")

        return {
            "title": title,
            "platform": "gfg",
            "problem_url": f"https://www.geeksforgeeks.org/problems/{slug}/1",
            "description": clean_desc,
            "difficulty": _normalize_difficulty(res.get("difficulty") or res.get("problem_level_text")),
            "constraints": constraints,
            "examples": [],
            "tags": topic_tags,
            "company_tags": company_tags,
        }
    except Exception as e:
        logger.warning("GFG problem fetch failed for %s: %s", slug, e)
        return None


async def search_catalog(
    search: str = "",
    difficulty: str = "",
    limit: int = 15,
) -> List[Dict[str, Any]]:
    """Browse popular GFG practice problems with company tags."""
    params: Dict[str, Any] = {
        "pageMode": "explore",
        "page": 1,
        "sortBy": "submissions",
    }
    try:
        async with httpx.AsyncClient(timeout=20, follow_redirects=False, headers={"User-Agent": "Mozilla/5.0 (compatible; DIA/1.0)"}) as client:
            resp = await client.get(f"{GFG_PRACTICE_API}/", params=params)
        if resp.status_code != 200:
            return []
        rows = resp.json().get("results") or []
    except Exception as e:
        logger.warning("GFG catalog fetch failed: %s", e)
        return []

    q = search.strip().lower()
    diff = difficulty.strip().lower()
    items: List[Dict[str, Any]] = []

    for r in rows:
        slug = r.get("slug")
        title = r.get("problem_name")
        if not slug or not title:
            continue
        mapped_diff = _normalize_difficulty(r.get("difficulty"))
        tags_obj = r.get("tags") or {}
        topic_tags = tags_obj.get("topic_tags") or []
        company_tags = tags_obj.get("company_tags") or []

        if diff and diff != "all" and mapped_diff != diff:
            continue
        if q:
            hay = f"{title} {' '.join(topic_tags)} {' '.join(company_tags)}".lower()
            if q not in hay:
                continue

        items.append(
            {
                "platform": "gfg",
                "problem_identifier": slug,
                "title": title,
                "difficulty": mapped_diff,
                "rating": None,
                "tags": topic_tags[:5],
                "company_tags": company_tags[:5],
                "problem_url": r.get("problem_url") or f"https://www.geeksforgeeks.org/problems/{slug}/1",
            }
        )
        if len(items) >= limit:
            break

    return items


async def fetch_user_profile(handle: str) -> Optional[Dict[str, Any]]:
    """Check public GeeksforGeeks user profile existence and extract public bio text."""
    clean = handle.strip()
    if not _SAFE_HANDLE_RE.fullmatch(clean):
        return None
    try:
        async with httpx.AsyncClient(
            timeout=15,
            follow_redirects=False,
            headers={"User-Agent": "Mozilla/5.0 (compatible; DIA/1.0)"},
        ) as client:
            resp = await client.get(f"https://www.geeksforgeeks.org/user/{clean}/")
        if resp.status_code != 200:
            return None
        gh_match = re.search(r'https?://(?:www\.)?github\.com/([A-Za-z0-9_.-]+)', resp.text)
        li_match = re.search(r'https?://(?:[a-z]+\.)?linkedin\.com/in/([A-Za-z0-9_.-]+)', resp.text)
        github_url = (
            f"https://github.com/{gh_match.group(1)}"
            if gh_match and gh_match.group(1).lower() not in ("geeksforgeeks", "orgs")
            else None
        )
        linkedin_url = f"https://linkedin.com/in/{li_match.group(1)}" if li_match else None
        return {
            "handle": clean,
            "github_url": github_url,
            "linkedin_url": linkedin_url,
            "bio_text": resp.text[:30000],
        }
    except Exception as e:
        logger.warning("GFG profile check failed for %s: %s", clean, e)
        return None


def is_gfg_url(url: str) -> bool:
    return detect_platform(url).platform == "gfg"
