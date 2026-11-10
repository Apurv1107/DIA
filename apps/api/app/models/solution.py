from sqlalchemy import Column, Text, DateTime, func, Boolean, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
import uuid

from app.database.session import Base


class Solution(Base):
    __tablename__ = "solutions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    problem_id = Column(UUID(as_uuid=True), ForeignKey("problems.id"), nullable=False, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id"), nullable=False, index=True)
    approach_type = Column(Text, nullable=False)
    language = Column(Text, nullable=False)
    source_code = Column(Text, nullable=False)
    explanation = Column(Text, nullable=True)
    time_complexity = Column(Text, nullable=True)
    space_complexity = Column(Text, nullable=True)
    correctness_notes = Column(Text, nullable=True)
    is_ai_generated = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    problem = relationship("Problem", back_populates="solutions")
    user = relationship("Profile", back_populates="solutions")
    execution_results = relationship("ExecutionResult", back_populates="solution", cascade="all, delete-orphan")
