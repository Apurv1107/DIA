from pydantic import BaseModel
from typing import Optional
from uuid import UUID


class TokenData(BaseModel):
    user_id: Optional[UUID] = None


class UserResponse(BaseModel):
    id: UUID
    email: Optional[str] = None
    full_name: Optional[str] = None
