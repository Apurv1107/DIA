from pydantic import BaseModel, ConfigDict, Field
from typing import Optional, List, Any
from datetime import datetime
from uuid import UUID


class ProblemBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=500)
    platform: Optional[str] = None
    problem_url: Optional[str] = None
    description: str = Field(..., min_length=1)
    difficulty: Optional[str] = None
    constraints: List[Any] = Field(default_factory=list)
    examples: List[Any] = Field(default_factory=list)
    tags: List[str] = Field(default_factory=list)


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


class ProblemResponse(ProblemBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    created_at: datetime
    updated_at: datetime
