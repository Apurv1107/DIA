"""LeetCode problem URL ingestion.

Extracts problem data from LeetCode problem pages using the public page metadata.
Respects LeetCode's terms of service - only fetches publicly accessible problem data.
"""

import json
import logging
import re
from typing import Optional, Dict, Any
import httpx

logger = logging.getLogger(__name__)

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
        constraints
      }
    }
    """

    try:
        async with httpx.AsyncClient(timeout=30) as client:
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

    # Parse constraints
    constraints_raw = question.get("constraints") or []
    constraints = constraints_raw if isinstance(constraints_raw, list) else [constraints_raw]

    return {
        "title": question.get("title", ""),
        "platform": "leetcode",
        "problem_url": url,
        "description": question.get("content", ""),
        "difficulty": question.get("difficulty", "").lower() if question.get("difficulty") else "medium",
        "constraints": constraints,
        "examples": examples,
        "tags": tags,
    }


def is_leetcode_url(url: str) -> bool:
    """Check if the URL is a LeetCode problem URL."""
    return "leetcode.com" in url.lower() or "leetcode.cn" in url.lower()
