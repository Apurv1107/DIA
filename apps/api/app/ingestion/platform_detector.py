"""Platform detection & SSRF-hardened URL validation from problem URLs.

Identifies which competitive programming platform a URL belongs to:
- LeetCode (leetcode.com, leetcode.cn)
- CodeChef (codechef.com, codechef.in)
- Codeforces (codeforces.com, mirror.codeforces.com)
- GeeksforGeeks (geeksforgeeks.org, practice.geeksforgeeks.org)
"""

import ipaddress
import re
from typing import Optional
from urllib.parse import urlparse
from pydantic import BaseModel, Field

SUPPORTED_PLATFORMS = ("leetcode", "codechef", "codeforces", "gfg")

_ALLOWED_HOSTS = {
    "leetcode.com": "leetcode",
    "www.leetcode.com": "leetcode",
    "leetcode.cn": "leetcode",
    "www.leetcode.cn": "leetcode",
    "codechef.com": "codechef",
    "www.codechef.com": "codechef",
    "codechef.in": "codechef",
    "www.codechef.in": "codechef",
    "codeforces.com": "codeforces",
    "www.codeforces.com": "codeforces",
    "mirror.codeforces.com": "codeforces",
    "geeksforgeeks.org": "gfg",
    "www.geeksforgeeks.org": "gfg",
    "practice.geeksforgeeks.org": "gfg",
}


class PlatformInfo(BaseModel):
    platform: str  # "leetcode", "codechef", "codeforces", "gfg", or "unknown"
    confidence: float = Field(ge=0.0, le=1.0)
    problem_identifier: Optional[str] = None


def _safe_platform_for_url(url: str) -> tuple[Optional[str], Optional[str]]:
    """Parse URL safely and return (platform, path) only if host matches strict allowlist."""
    try:
        parsed = urlparse(url.strip())
    except ValueError:
        return None, None

    if parsed.scheme.lower() not in ("https", "http"):
        return None, None
    if parsed.username or parsed.password:
        return None, None
    if parsed.port not in (None, 80, 443):
        return None, None

    host = (parsed.hostname or "").strip().lower().rstrip(".")
    if not host:
        return None, None

    # Block IP literals explicitly (prevents decimal/IPv4/IPv6 SSRF)
    try:
        ipaddress.ip_address(host)
        return None, None
    except ValueError:
        pass

    platform = _ALLOWED_HOSTS.get(host)
    if not platform:
        return None, None

    return platform, parsed.path or "/"


def detect_platform(url: str) -> PlatformInfo:
    """Detect the platform and canonical problem identifier from a validated URL."""
    url_clean = url.strip()
    platform, path = _safe_platform_for_url(url_clean)
    if not platform or path is None:
        return PlatformInfo(
            platform="unknown",
            confidence=0.0,
            problem_identifier=None,
        )

    path_lower = path.lower()

    if platform == "leetcode":
        match = re.search(r"/problems/([a-z0-9-]+)", path_lower)
        if match:
            return PlatformInfo(
                platform="leetcode",
                confidence=0.98,
                problem_identifier=match.group(1),
            )
        return PlatformInfo(platform="leetcode", confidence=0.5, problem_identifier=None)

    if platform == "codechef":
        match = re.search(r"/problems/([A-Za-z0-9_]+)", path)
        if match:
            return PlatformInfo(
                platform="codechef",
                confidence=0.98,
                problem_identifier=match.group(1).upper(),
            )
        return PlatformInfo(platform="codechef", confidence=0.5, problem_identifier=None)

    if platform == "codeforces":
        m1 = re.search(r"/problemset/problem/(\d+)/([A-Za-z0-9]+)", path)
        m2 = re.search(r"/(?:contest|gym)/(\d+)/problem/([A-Za-z0-9]+)", path)
        match = m1 or m2
        if match:
            cid, idx = match.group(1), match.group(2).upper()
            return PlatformInfo(
                platform="codeforces",
                confidence=0.98,
                problem_identifier=f"{cid}{idx}",
            )
        return PlatformInfo(platform="codeforces", confidence=0.5, problem_identifier=None)

    if platform == "gfg":
        match = re.search(r"/problems/([a-z0-9-]+)", path_lower)
        if match:
            return PlatformInfo(
                platform="gfg",
                confidence=0.98,
                problem_identifier=match.group(1),
            )
        return PlatformInfo(platform="gfg", confidence=0.5, problem_identifier=None)

    return PlatformInfo(platform="unknown", confidence=0.0, problem_identifier=None)


def is_supported_platform(url: str) -> bool:
    """Check if the URL strictly belongs to an allowlisted competitive programming host."""
    return detect_platform(url).platform in SUPPORTED_PLATFORMS
