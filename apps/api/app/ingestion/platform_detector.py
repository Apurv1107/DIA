"""Platform detection from problem URLs.

Identifies which competitive programming platform a URL belongs to.
"""

from typing import Optional
from pydantic import BaseModel, Field


class PlatformInfo(BaseModel):
    platform: str  # "leetcode", "codechef", or "unknown"
    confidence: float = Field(ge=0.0, le=1.0)
    problem_identifier: Optional[str] = None


# URL patterns for supported platforms
PLATFORM_PATTERNS = [
    {
        "platform": "leetcode",
        "domains": ["leetcode.com", "leetcode.cn"],
        "path_patterns": ["/problems/", "/problem/"],
        "identifier_pattern": r"/problems/([a-z0-9-]+)",
    },
    {
        "platform": "codechef",
        "domains": ["codechef.com", "codechef.in"],
        "path_patterns": ["/problems/"],
        "identifier_pattern": r"/problems/([A-Z0-9]+)",
    },
]


def detect_platform(url: str) -> PlatformInfo:
    """Detect the platform from a problem URL.

    Args:
        url: The problem URL to analyze.

    Returns:
        PlatformInfo with platform name, confidence, and problem identifier.
    """
    url_lower = url.lower()

    for pattern in PLATFORM_PATTERNS:
        for domain in pattern["domains"]:
            if domain in url_lower:
                # Check path patterns
                for path_pattern in pattern["path_patterns"]:
                    if path_pattern in url_lower:
                        # Extract identifier
                        import re
                        match = re.search(pattern["identifier_pattern"], url)
                        identifier = match.group(1) if match else None
                        return PlatformInfo(
                            platform=pattern["platform"],
                            confidence=0.95,
                            problem_identifier=identifier,
                        )
                # Domain matched but path didn't - lower confidence
                return PlatformInfo(
                    platform=pattern["platform"],
                    confidence=0.5,
                    problem_identifier=None,
                )

    return PlatformInfo(
        platform="unknown",
        confidence=0.0,
        problem_identifier=None,
    )


def is_supported_platform(url: str) -> bool:
    """Check if the URL belongs to a supported platform."""
    return detect_platform(url).platform != "unknown"
