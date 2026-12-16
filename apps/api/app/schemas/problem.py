import ipaddress
from datetime import datetime
from typing import Optional, List, Any
from urllib.parse import urlparse
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


def _validate_safe_problem_url(value: Optional[str]) -> Optional[str]:
    """Validate optional problem_url: strictly https://, <=2048 chars, public hostname only."""
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if len(cleaned) > 2048:
        raise ValueError("problem_url must be 2048 characters or fewer.")
    try:
        parsed = urlparse(cleaned)
    except ValueError as exc:
        raise ValueError("Invalid problem_url.") from exc

    if parsed.scheme.lower() != "https":
        raise ValueError("problem_url must use https://.")
    if parsed.username or parsed.password:
        raise ValueError("problem_url cannot contain embedded credentials.")
    host = (parsed.hostname or "").strip().lower().rstrip(".")
    if not host or host == "localhost" or host.endswith(".local") or "." not in host:
        raise ValueError("problem_url must reference a valid public domain.")
    try:
        ipaddress.ip_address(host)
        raise ValueError("problem_url cannot reference raw IP addresses.")
    except ValueError as exc:
        if "cannot reference raw IP" in str(exc):
            raise
    return cleaned


class ProblemBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=500)
    platform: Optional[str] = None
    problem_url: Optional[str] = None
    description: str = Field(..., min_length=1)
    difficulty: Optional[str] = None
    constraints: List[Any] = Field(default_factory=list)
    examples: List[Any] = Field(default_factory=list)
    tags: List[str] = Field(default_factory=list)

    @field_validator("problem_url")
    @classmethod
    def check_problem_url(cls, v: Optional[str]) -> Optional[str]:
        return _validate_safe_problem_url(v)


class ProblemCreate(ProblemBase):
    pass


class ProblemUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=500)
    platform: Optional[str] = None
    problem_url: Optional[str] = None
    description: Optional[str] = Field(None, min_length=1)
    difficulty: Optional[str] = None
    constraints: Optional[List[Any]] = None
    examples: Optional[List[Any]] = None
    tags: Optional[List[str]] = None

    @field_validator("problem_url")
    @classmethod
    def check_problem_url(cls, v: Optional[str]) -> Optional[str]:
        return _validate_safe_problem_url(v)


class ProblemResponse(ProblemBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    created_at: datetime
    updated_at: datetime
