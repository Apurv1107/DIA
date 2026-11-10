"""CodeChef problem URL ingestion.

Extracts problem data from CodeChef problem pages.
Respects CodeChef's terms of service - only fetches publicly accessible problem data.
"""

import logging
import re
from typing import Optional, Dict, Any
import httpx

logger = logging.getLogger(__name__)


def _extract_problem_code(url: str) -> Optional[str]:
    """Extract the problem code from a CodeChef URL."""
    match = re.search(r"/problems/([A-Z0-9]+)", url, re.IGNORECASE)
    return match.group(1).upper() if match else None


async def fetch_problem(url: str) -> Optional[Dict[str, Any]]:
    """Fetch problem data from CodeChef.

    Fetches the problem page HTML and extracts problem details from embedded JSON.
    Returns None if the problem cannot be fetched.

    Args:
        url: CodeChef problem URL.

    Returns:
        Dict with title, description, difficulty, constraints, examples, tags, platform, problem_url.
    """
    code = _extract_problem_code(url)
    if not code:
        logger.warning(f"Could not extract problem code from CodeChef URL: {url}")
        return None

    try:
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.get(
                url,
                headers={
                    "User-Agent": "Mozilla/5.0 (compatible; DIA/1.0)",
                    "Accept": "text/html",
                },
                follow_redirects=True,
            )
    except httpx.RequestError as e:
        logger.error(f"CodeChef request failed: {e}")
        return None

    if resp.status_code != 200:
        logger.warning(f"CodeChef returned status {resp.status_code}")
        return None

    html = resp.text

    # Extract title from <title> tag
    title_match = re.search(r"<title>(.*?)</title>", html, re.IGNORECASE | re.DOTALL)
    title = title_match.group(1).strip() if title_match else code
    # Remove " - CodeChef" suffix
    title = re.sub(r"\s*[-–]\s*CodeChef\s*$", "", title, flags=re.IGNORECASE).strip()

    # Try to extract problem statement content
    description = ""
    # Look for common CodeChef content patterns
    statement_match = re.search(
        r'<div[^>]*class="[^"]*statement[^"]*"[^>]*>(.*?)</div>',
        html,
        re.IGNORECASE | re.DOTALL,
    )
    if statement_match:
        description = _strip_html(statement_match.group(1))

    if not description:
        # Fallback: look for problem text in any content div
        content_match = re.search(
            r'<div[^>]*class="[^"]*content[^"]*"[^>]*>(.*?)</div>',
            html,
            re.IGNORECASE | re.DOTALL,
        )
        if content_match:
            description = _strip_html(content_match.group(1))

    # Extract difficulty (CodeChef often has difficulty badges)
    difficulty = "medium"
    difficulty_match = re.search(
        r'(Easy|Medium|Hard)', html, re.IGNORECASE
    )
    if difficulty_match:
        difficulty = difficulty_match.group(1).lower()

    tags = [code]  # Use problem code as a tag

    return {
        "title": title,
        "platform": "codechef",
        "problem_url": url,
        "description": description or f"Problem {code} from CodeChef. Description extraction limited.",
        "difficulty": difficulty,
        "constraints": [],
        "examples": [],
        "tags": tags,
    }


def _strip_html(html_text: str) -> str:
    """Remove HTML tags and decode common entities."""
    text = re.sub(r"<script.*?</script>", "", html_text, flags=re.IGNORECASE | re.DOTALL)
    text = re.sub(r"<style.*?</style>", "", html_text, flags=re.IGNORECASE | re.DOTALL)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"&nbsp;", " ", text)
    text = re.sub(r"&amp;", "&", text)
    text = re.sub(r"&lt;", "<", text)
    text = re.sub(r"&gt;", ">", text)
    text = re.sub(r"&quot;", '"', text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def is_codechef_url(url: str) -> bool:
    """Check if the URL is a CodeChef problem URL."""
    return "codechef.com" in url.lower() or "codechef.in" in url.lower()
