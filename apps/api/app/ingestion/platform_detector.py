"""Platform detection from problem URLs.

Identifies which competitive programming platform a URL belongs to:
- LeetCode (leetcode.com, leetcode.cn)
- CodeChef (codechef.com, codechef.in)
- Codeforces (codeforces.com, mirror.codeforces.com)
- GeeksforGeeks (geeksforgeeks.org, practice.geeksforgeeks.org)
"""

import re
from typing import Optional
from pydantic import BaseModel, Field

SUPPORTED_PLATFORMS = ("leetcode", "codechef", "codeforces", "gfg")


class PlatformInfo(BaseModel):
    platform: str  # "leetcode", "codechef", "codeforces", "gfg", or "unknown"
    confidence: float = Field(ge=0.0, le=1.0)
    problem_identifier: Optional[str] = None


def detect_platform(url: str) -> PlatformInfo:
    """Detect the platform and canonical problem identifier from a problem URL."""
    url_clean = url.strip()
    url_lower = url_clean.lower()

    # 1. LeetCode
    if "leetcode.com" in url_lower or "leetcode.cn" in url_lower:
        match = re.search(r"/problems/([a-z0-9-]+)", url_lower)
        if match:
            return PlatformInfo(
                platform="leetcode",
                confidence=0.98,
                problem_identifier=match.group(1),
            )
        return PlatformInfo(platform="leetcode", confidence=0.5, problem_identifier=None)

    # 2. CodeChef (supports /problems/CODE and /CONTEST/problems/CODE)
    if "codechef.com" in url_lower or "codechef.in" in url_lower:
        match = re.search(r"/problems/([A-Za-z0-9_]+)", url_clean)
        if match:
            return PlatformInfo(
                platform="codechef",
                confidence=0.98,
                problem_identifier=match.group(1).upper(),
            )
        return PlatformInfo(platform="codechef", confidence=0.5, problem_identifier=None)

    # 3. Codeforces (supports /problemset/problem/{cid}/{idx}, /contest/{cid}/problem/{idx}, /gym/{cid}/problem/{idx})
    if "codeforces.com" in url_lower:
        m1 = re.search(r"/problemset/problem/(\d+)/([A-Za-z0-9]+)", url_clean)
        m2 = re.search(r"/(?:contest|gym)/(\d+)/problem/([A-Za-z0-9]+)", url_clean)
        match = m1 or m2
        if match:
            cid, idx = match.group(1), match.group(2).upper()
            return PlatformInfo(
                platform="codeforces",
                confidence=0.98,
                problem_identifier=f"{cid}{idx}",
            )
        return PlatformInfo(platform="codeforces", confidence=0.5, problem_identifier=None)

    # 4. GeeksforGeeks (supports geeksforgeeks.org/problems/{slug} and practice.geeksforgeeks.org/problems/{slug})
    if "geeksforgeeks.org" in url_lower:
        match = re.search(r"/problems/([a-z0-9-]+)", url_lower)
        if match:
            return PlatformInfo(
                platform="gfg",
                confidence=0.98,
                problem_identifier=match.group(1),
            )
        return PlatformInfo(platform="gfg", confidence=0.5, problem_identifier=None)

    return PlatformInfo(
        platform="unknown",
        confidence=0.0,
        problem_identifier=None,
    )


def is_supported_platform(url: str) -> bool:
    """Check if the URL belongs to a supported platform."""
    return detect_platform(url).platform in SUPPORTED_PLATFORMS
