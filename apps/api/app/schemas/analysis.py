from pydantic import BaseModel, ConfigDict, Field
from typing import Optional, Any, Dict
from datetime import datetime
from uuid import UUID


class ProblemAnalysisBase(BaseModel):
    analysis: Dict[str, Any] = Field(default_factory=dict)
    model: Optional[str] = None
    provider: Optional[str] = None
    prompt_version: Optional[str] = "v1"


class ProblemAnalysisCreate(ProblemAnalysisBase):
    problem_id: Optional[UUID] = None


class ProblemAnalysisResponse(ProblemAnalysisBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    problem_id: UUID
    user_id: UUID
    created_at: datetime
    updated_at: datetime
