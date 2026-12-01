from pydantic import BaseModel, ConfigDict, Field
from typing import Optional
from datetime import datetime
from uuid import UUID


class SolutionBase(BaseModel):
    approach_type: str = Field(..., min_length=1)
    language: str = Field(..., min_length=1)
    source_code: str = Field(..., min_length=1)
    explanation: Optional[str] = None
    time_complexity: Optional[str] = None
    space_complexity: Optional[str] = None
    correctness_notes: Optional[str] = None
    is_ai_generated: bool = True


class SolutionCreate(SolutionBase):
    problem_id: Optional[UUID] = None


class SolutionResponse(SolutionBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    problem_id: UUID
    user_id: UUID
    created_at: datetime
    updated_at: datetime
