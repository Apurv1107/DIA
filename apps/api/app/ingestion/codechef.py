"""CodeChef JSON API problem ingestion, catalog, and profile verification.

Uses CodeChef's public JSON API:
- https://www.codechef.com/api/contests/{CONTEST_OR_PRACTICE}/problems/{CODE}
"""

import html as _html
import logging
import re
from typing import Any, Dict, List, Optional, Tuple
import httpx

from app.ingestion.platform_detector import detect_platform

logger = logging.getLogger(__name__)

_SAFE_HANDLE_RE = re.compile(r"^[A-Za-z0-9_.-]{1,64}$")

CC_API_BASE = "https://www.codechef.com/api/contests"

CURATED_CODECHEF_CATALOG = [
    {"code": "FLOW001", "title": "Add Two Numbers", "difficulty": "easy", "rating": 242, "tags": ["Basic Programming", "Implementation"]},
    {"code": "START01", "title": "Number Mirror", "difficulty": "easy", "rating": 200, "tags": ["Basic Math", "Input/Output"]},
    {"code": "HS08TEST", "title": "ATM", "difficulty": "easy", "rating": 410, "tags": ["Conditionals", "Precision"]},
    {"code": "INTEST", "title": "Enormous Input Test", "difficulty": "easy", "rating": 464, "tags": ["Fast I/O", "Loops"]},
    {"code": "FCTRL2", "title": "Small factorials", "difficulty": "easy", "rating": 648, "tags": ["Big Integers", "Math"]},
    {"code": "TSORT", "title": "Turbo Sort", "difficulty": "easy", "rating": 667, "tags": ["Sorting", "Arrays"]},
    {"code": "SUMTRIAN", "title": "Sums in a Triangle", "difficulty": "medium", "rating": 1190, "tags": ["Dynamic Programming", "Grid"]},
    {"code": "LAPIN", "title": "Lapindromes", "difficulty": "medium", "rating": 1159, "tags": ["Strings", "Frequency Array"]},
    {"code": "CARVANS", "title": "Carvans", "difficulty": "medium", "rating": 1221, "tags": ["Greedy", "Arrays"]},
    {"code": "COINS", "title": "Bytelandian gold coins", "difficulty": "medium", "rating": 1465, "tags": ["Dynamic Programming", "Memoization"]},
    {"code": "MARBLES", "title": "Marbles", "difficulty": "hard", "rating": 1689, "tags": ["Combinatorics", "Math"]},
    {"code": "TWTCLOSE", "title": "Closing the Tweets", "difficulty": "medium", "rating": 1368, "tags": ["Simulation", "Hash Set"]},
]


def _extract_contest_and_code(url: str) -> Optional[Tuple[str, str]]:
    """Extract (contest_code, problem_code) from a CodeChef URL."""
    m_contest = re.search(r"codechef\.(?:com|in)/([A-Za-z0-9_]+)/problems/([A-Za-z0-9_]+)", url, re.IGNORECASE)
    if m_contest:
        return m_contest.group(1).upper(), m_contest.group(2).upper()

    m_practice = re.search(r"/problems/([A-Za-z0-9_]+)", url, re.IGNORECASE)
    if m_practice:
        return "PRACTICE", m_practice.group(1).upper()

    return None


def _rating_to_difficulty(rating_raw: Any) -> str:
    try:
        r = int(rating_raw)
    except (TypeError, ValueError):
        return "medium"
    if r <= 0:
        return "medium"
    if r < 1150:
        return "easy"
    if r < 1750:
        return "medium"
    return "hard"


def _clean_text(raw: str) -> str:
    if not raw:
        return ""
    text = re.sub(r"<script.*?</script>", "", raw, flags=re.IGNORECASE | re.DOTALL)
    text = re.sub(r"<style.*?</style>", "", text, flags=re.IGNORECASE | re.DOTALL)
    text = re.sub(r"</(p|div|pre|ul|ol|h[1-6]|tr)>|<br\s*/?>", "\n", text, flags=re.IGNORECASE)
    text = re.sub(r"<li[^>]*>", "\n- ", text, flags=re.IGNORECASE)
    text = re.sub(r"<[^>]+>", "", text)
    text = _html.unescape(text)
    # Convert LaTeX inline delimiters $...$ or $$$...$$$ cleanly
    text = text.replace("$$$", "")
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


async def fetch_problem(url: str) -> Optional[Dict[str, Any]]:
    """Fetch structured problem data from CodeChef's public JSON API."""
    if detect_platform(url).platform != "codechef":
        return None
    extracted = _extract_contest_and_code(url)
    if not extracted:
        return None
    contest_code, problem_code = extracted

    endpoints = [f"{CC_API_BASE}/{contest_code}/problems/{problem_code}"]
    if contest_code != "PRACTICE":
        endpoints.append(f"{CC_API_BASE}/PRACTICE/problems/{problem_code}")

    data = None
    async with httpx.AsyncClient(
        timeout=20,
        follow_redirects=False,
        headers={"User-Agent": "Mozilla/5.0 (compatible; DIA/1.0)"},
    ) as client:
        for ep in endpoints:
            try:
                resp = await client.get(ep)
                if resp.status_code == 200:
                    cand = resp.json()
                    if cand.get("status") == "success" or cand.get("problem_name"):
                        data = cand
                        break
            except Exception as e:
                logger.warning("CodeChef API fetch error (%s): %s", ep, e)

    if not data:
        return None

    title = data.get("problem_name") or problem_code
    comps = data.get("problemComponents") or {}
    parts = []
    if comps.get("statement"):
        parts.append(_clean_text(comps["statement"]))
    if comps.get("inputFormat"):
        parts.append("Input Format:\n" + _clean_text(comps["inputFormat"]))
    if comps.get("outputFormat"):
        parts.append("Output Format:\n" + _clean_text(comps["outputFormat"]))

    description = "\n\n".join(p for p in parts if p) or _clean_text(data.get("body", "")) or f"CodeChef Problem {problem_code}"

    constraints_list: List[str] = []
    if comps.get("constraints"):
        for ln in _clean_text(comps["constraints"]).splitlines():
            clean_ln = ln.lstrip("-•* ").strip()
            if clean_ln:
                constraints_list.append(clean_ln)

    examples = []
    for tc in comps.get("sampleTestCases") or []:
        if isinstance(tc, dict) and not tc.get("isDeleted"):
            examples.append(
                {
                    "input": str(tc.get("input", "")).strip(),
                    "expected_output": str(tc.get("output", "")).strip(),
                    "explanation": _clean_text(str(tc.get("explanation", ""))),
                }
            )

    raw_tags = (data.get("user_tags") or []) + (data.get("computed_tags") or [])
    tags = []
    seen = set()
    for t in raw_tags + [problem_code]:
        ts = str(t).strip()
        if ts and ts.lower() not in seen:
            seen.add(ts.lower())
            tags.append(ts)

    rating = data.get("difficulty_rating")
    difficulty = _rating_to_difficulty(rating)

    return {
        "title": title,
        "platform": "codechef",
        "problem_url": f"https://www.codechef.com/problems/{problem_code}",
        "description": description,
        "difficulty": difficulty,
        "constraints": constraints_list,
        "examples": examples,
        "tags": tags[:8],
        "company_tags": [],
        "rating": int(rating) if str(rating).isdigit() and int(rating) > 0 else None,
    }


async def search_catalog(
    search: str = "",
    difficulty: str = "",
    limit: int = 15,
) -> List[Dict[str, Any]]:
    q = search.strip().lower()
    diff = difficulty.strip().lower()
    results = []
    for item in CURATED_CODECHEF_CATALOG:
        if diff and diff != "all" and item["difficulty"] != diff:
            continue
        if q:
            hay = f"{item['code']} {item['title']} {' '.join(item['tags'])}".lower()
            if q not in hay:
                continue
        results.append(
            {
                "platform": "codechef",
                "problem_identifier": item["code"],
                "title": f"{item['code']} - {item['title']}",
                "difficulty": item["difficulty"],
                "rating": item["rating"],
                "tags": item["tags"],
                "company_tags": [],
                "problem_url": f"https://www.codechef.com/problems/{item['code']}",
            }
        )
        if len(results) >= limit:
            break
    return results


async def fetch_user_profile(handle: str) -> Optional[Dict[str, Any]]:
    """Check CodeChef public profile and extract rating + solved problem codes."""
    clean = handle.strip()
    if not _SAFE_HANDLE_RE.fullmatch(clean):
        return None
    try:
        async with httpx.AsyncClient(
            timeout=15,
            follow_redirects=False,
            headers={"User-Agent": "Mozilla/5.0 (compatible; DIA/1.0)"},
        ) as client:
            resp = await client.get(f"https://www.codechef.com/users/{clean}")
        if resp.status_code != 200 or "Page Not Found" in resp.text:
            return None
        m_rating = re.search(r'class="rating-number"[^>]*>(\d+)', resp.text)
        rating = int(m_rating.group(1)) if m_rating else None
        gh_match = re.search(r'https?://(?:www\.)?github\.com/([A-Za-z0-9_.-]+)', resp.text)
        li_match = re.search(r'https?://(?:[a-z]+\.)?linkedin\.com/in/([A-Za-z0-9_.-]+)', resp.text)
        github_url = f"https://github.com/{gh_match.group(1)}" if gh_match and gh_match.group(1).lower() != "codechef" else None
        linkedin_url = f"https://linkedin.com/in/{li_match.group(1)}" if li_match else None
        return {
            "handle": clean,
            "rating": rating,
            "github_url": github_url,
            "linkedin_url": linkedin_url,
            "bio_text": resp.text[:40000],
            "raw_html": resp.text,
        }
    except Exception as e:
        logger.warning("CodeChef user profile fetch failed for %s: %s", clean, e)
        return None


async def check_user_solved_problem(
    handle: str,
    problem_url: Optional[str],
    problem_title: str,
) -> Optional[Dict[str, Any]]:
    """Check whether CodeChef public user page lists the problem code as solved."""
    extracted = _extract_contest_and_code(problem_url or "") if problem_url else None
    code = extracted[1] if extracted else None
    if not code:
        m = re.match(r"^([A-Z0-9_]{3,16})\s*[-:]", problem_title.strip())
        if m:
            code = m.group(1)
    if not code:
        return None

    prof = await fetch_user_profile(handle)
    if not prof:
        return None
    html = prof.get("raw_html", "")
    if re.search(rf"\b{re.escape(code)}\b", html):
        return {
            "verified": True,
            "platform": "codechef",
            "handle": handle.strip(),
            "submission_id": code,
        }
    return None


def is_codechef_url(url: str) -> bool:
    return detect_platform(url).platform == "codechef"
