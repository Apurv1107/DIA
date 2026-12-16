"""LeetCode problem URL ingestion.

Extracts problem data from LeetCode problem pages using the public page metadata.
Respects LeetCode's terms of service - only fetches publicly accessible problem data.
"""

import json
import logging
import re
from typing import Optional, Dict, Any
import httpx

from app.ingestion.platform_detector import detect_platform

logger = logging.getLogger(__name__)

_SAFE_HANDLE_RE = re.compile(r"^[A-Za-z0-9_.-]{1,64}$")

LEETCODE_GRAPHQL_URL = "https://leetcode.com/graphql"


def _extract_problem_slug(url: str) -> Optional[str]:
    """Extract the problem slug from a LeetCode URL."""
    match = re.search(r"/problems/([a-z0-9-]+)", url)
    return match.group(1) if match else None


async def fetch_problem(url: str) -> Optional[Dict[str, Any]]:
    """Fetch problem data from LeetCode.

    Uses LeetCode's public GraphQL API to fetch problem details.
    Returns None if the problem cannot be fetched (e.g., requires login, doesn't exist).

    Args:
        url: LeetCode problem URL.

    Returns:
        Dict with title, description, difficulty, constraints, examples, tags, platform, problem_url.
    """
    if detect_platform(url).platform != "leetcode":
        return None
    slug = _extract_problem_slug(url)
    if not slug:
        logger.warning(f"Could not extract slug from LeetCode URL: {url}")
        return None

    query = """
    query getQuestionDetail($titleSlug: String!) {
      question(titleSlug: $titleSlug) {
        questionId
        title
        content
        difficulty
        exampleTestcases
        topicTags {
          name
        }
      }
    }
    """

    try:
        async with httpx.AsyncClient(timeout=30, follow_redirects=False) as client:
            resp = await client.post(
                LEETCODE_GRAPHQL_URL,
                json={"query": query, "variables": {"titleSlug": slug}},
                headers={
                    "Content-Type": "application/json",
                    "Referer": "https://leetcode.com/",
                    "User-Agent": "Mozilla/5.0 (compatible; DIA/1.0)",
                },
            )
    except httpx.RequestError as e:
        logger.error(f"LeetCode request failed: {e}")
        return None

    if resp.status_code != 200:
        logger.warning(f"LeetCode returned status {resp.status_code}")
        return None

    try:
        data = resp.json()
    except json.JSONDecodeError:
        logger.warning("LeetCode returned invalid JSON")
        return None

    if "errors" in data or not data.get("data", {}).get("question"):
        logger.warning(f"LeetCode GraphQL error: {data.get('errors', 'question not found')}")
        return None

    question = data["data"]["question"]

    # Parse example testcases (LeetCode returns them as newline-separated strings)
    example_testcases = question.get("exampleTestcases", "") or ""
    examples = []
    if example_testcases:
        parts = example_testcases.split("\n")
        for i in range(0, len(parts), 2):
            if i + 1 < len(parts):
                examples.append({
                    "input": parts[i],
                    "expected_output": parts[i + 1],
                })

    # Parse tags
    tags = [tag.get("name", "") for tag in question.get("topicTags", []) if tag.get("name")]

    raw_html = question.get("content") or ""
    constraints = _extract_constraints(raw_html)
    clean_description = _html_to_text(raw_html) or question.get("title", "")

    return {
        "title": question.get("title", ""),
        "platform": "leetcode",
        "problem_url": url,
        "description": clean_description,
        "difficulty": question.get("difficulty", "").lower() if question.get("difficulty") else "medium",
        "constraints": constraints,
        "examples": examples,
        "tags": tags,
    }


def _html_to_text(html_text: str) -> str:
    """Convert LeetCode HTML problem description into clean readable text."""
    import html as _html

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


def _extract_constraints(html_text: str) -> list:
    """Extract bulleted constraints from LeetCode HTML content if present."""
    import html as _html

    if not html_text:
        return []
    match = re.search(r"Constraints:.*?<ul>(.*?)</ul>", html_text, flags=re.IGNORECASE | re.DOTALL)
    if not match:
        return []
    items = re.findall(r"<li[^>]*>(.*?)</li>", match.group(1), flags=re.IGNORECASE | re.DOTALL)
    cleaned = []
    for item in items:
        item_txt = re.sub(r"<sup>(.*?)</sup>", r"^\1", item, flags=re.IGNORECASE | re.DOTALL)
        item_txt = re.sub(r"<[^>]+>", "", item_txt)
        item_txt = _html.unescape(item_txt).strip()
        if item_txt:
            cleaned.append(item_txt)
    return cleaned


def is_leetcode_url(url: str) -> bool:
    """Check if the URL is a LeetCode problem URL."""
    return detect_platform(url).platform == "leetcode"


async def search_catalog(
    search: str = "",
    difficulty: str = "",
    limit: int = 15,
) -> list:
    """Browse/search public LeetCode problemset via GraphQL."""
    query = """
    query problemsetQuestionList($categorySlug: String, $limit: Int, $skip: Int, $filters: QuestionListFilterInput) {
      problemsetQuestionList: questionList(
        categorySlug: $categorySlug
        limit: $limit
        skip: $skip
        filters: $filters
      ) {
        questions: data {
          questionFrontendId
          title
          titleSlug
          difficulty
          isPaidOnly
          topicTags {
            name
          }
        }
      }
    }
    """
    filters: Dict[str, Any] = {}
    if search.strip():
        filters["searchKeywords"] = search.strip()
    if difficulty.strip().lower() in ("easy", "medium", "hard"):
        filters["difficulty"] = difficulty.strip().upper()

    try:
        async with httpx.AsyncClient(timeout=20, follow_redirects=False) as client:
            resp = await client.post(
                LEETCODE_GRAPHQL_URL,
                json={
                    "query": query,
                    "variables": {"categorySlug": "", "skip": 0, "limit": max(limit * 2, 20), "filters": filters},
                },
                headers={
                    "Content-Type": "application/json",
                    "Referer": "https://leetcode.com/",
                    "User-Agent": "Mozilla/5.0 (compatible; DIA/1.0)",
                },
            )
        if resp.status_code != 200:
            return []
        questions = (
            resp.json()
            .get("data", {})
            .get("problemsetQuestionList", {})
            .get("questions", [])
        )
    except Exception as e:
        logger.warning("LeetCode catalog search failed: %s", e)
        return []

    results = []
    for q in questions:
        if q.get("isPaidOnly"):
            continue
        slug = q.get("titleSlug")
        title = q.get("title")
        if not slug or not title:
            continue
        qid = q.get("questionFrontendId")
        display_title = f"{qid}. {title}" if qid else title
        results.append(
            {
                "platform": "leetcode",
                "problem_identifier": slug,
                "title": display_title,
                "difficulty": (q.get("difficulty") or "medium").lower(),
                "rating": None,
                "tags": [t.get("name") for t in (q.get("topicTags") or []) if t.get("name")][:5],
                "company_tags": [],
                "problem_url": f"https://leetcode.com/problems/{slug}/",
            }
        )
        if len(results) >= limit:
            break
    return results


async def fetch_user_profile(handle: str) -> Optional[Dict[str, Any]]:
    """Fetch LeetCode public profile metadata & bio via GraphQL."""
    clean = handle.strip()
    if not _SAFE_HANDLE_RE.fullmatch(clean):
        return None
    query = """
    query getUserProfile($username: String!) {
      matchedUser(username: $username) {
        username
        githubUrl
        linkedinUrl
        twitterUrl
        profile {
          realName
          aboutMe
          websites
          ranking
          userAvatar
        }
        submitStatsGlobal {
          acSubmissionNum {
            difficulty
            count
          }
        }
      }
    }
    """
    try:
        async with httpx.AsyncClient(timeout=15, follow_redirects=False) as client:
            resp = await client.post(
                LEETCODE_GRAPHQL_URL,
                json={"query": query, "variables": {"username": clean}},
                headers={
                    "Content-Type": "application/json",
                    "Referer": "https://leetcode.com/",
                    "User-Agent": "Mozilla/5.0 (compatible; DIA/1.0)",
                },
            )
        if resp.status_code != 200:
            return None
        matched = resp.json().get("data", {}).get("matchedUser")
        if not matched:
            return None
        prof = matched.get("profile") or {}
        ac_list = (matched.get("submitStatsGlobal") or {}).get("acSubmissionNum") or []
        total_solved = next((x.get("count") for x in ac_list if x.get("difficulty") == "All"), None)
        websites = prof.get("websites") or []
        return {
            "handle": matched.get("username", clean),
            "ranking": prof.get("ranking"),
            "total_solved": total_solved,
            "avatar": prof.get("userAvatar"),
            "github_url": matched.get("githubUrl"),
            "linkedin_url": matched.get("linkedinUrl"),
            "websites": websites if isinstance(websites, list) else [],
            "bio_text": f"{prof.get('realName', '')} {prof.get('aboutMe', '')}".strip(),
        }
    except Exception as e:
        logger.warning("LeetCode profile fetch failed for %s: %s", clean, e)
        return None


async def check_user_solved_problem(
    handle: str,
    problem_url: Optional[str],
    problem_title: str,
) -> Optional[Dict[str, Any]]:
    """Verify via LeetCode recentAcSubmissionList whether `handle` recently solved the problem."""
    target_slug = _extract_problem_slug(problem_url or "") if problem_url else None
    clean_title = re.sub(r"^\d+\.\s*", "", problem_title).strip().lower()

    query = """
    query recentAc($username: String!) {
      recentAcSubmissionList(username: $username, limit: 25) {
        id
        title
        titleSlug
        timestamp
      }
    }
    """
    try:
        async with httpx.AsyncClient(timeout=15, follow_redirects=False) as client:
            resp = await client.post(
                LEETCODE_GRAPHQL_URL,
                json={"query": query, "variables": {"username": handle.strip()}},
                headers={
                    "Content-Type": "application/json",
                    "Referer": "https://leetcode.com/",
                    "User-Agent": "Mozilla/5.0 (compatible; DIA/1.0)",
                },
            )
        if resp.status_code != 200:
            return None
        subs = resp.json().get("data", {}).get("recentAcSubmissionList") or []
        for sub in subs:
            sub_slug = sub.get("titleSlug")
            sub_title = (sub.get("title") or "").strip().lower()
            if (target_slug and sub_slug == target_slug) or (clean_title and sub_title == clean_title):
                return {
                    "verified": True,
                    "platform": "leetcode",
                    "handle": handle.strip(),
                    "submission_id": str(sub.get("id", "")),
                    "submitted_at": sub.get("timestamp"),
                }
        return None
    except Exception as e:
        logger.warning("LeetCode recentAC check failed: %s", e)
        return None
