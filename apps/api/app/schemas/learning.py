from pydantic import BaseModel, ConfigDict, Field
from typing import Optional, Dict, Any
from datetime import datetime
from uuid import UUID


class LearningRecordBase(BaseModel):
    problem_id: UUID
    status: str = Field(default="not_attempted")
    independent_attempt: bool = False
    hint_count: int = Field(default=0, ge=0)
    user_notes: Optional[str] = None
    confidence_rating: Optional[int] = Field(None, ge=1, le=5)
    last_attempted_at: Optional[datetime] = None
    next_revision_at: Optional[datetime] = None


class LearningRecordCreate(LearningRecordBase):
    pass


class LearningRecordResponse(LearningRecordBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    external_verified: bool = False
    external_submission_id: Optional[str] = None
    external_verified_at: Optional[datetime] = None
    external_metadata: Dict[str, Any] = Field(default_factory=dict)
    created_at: datetime
    updated_at: datetime
