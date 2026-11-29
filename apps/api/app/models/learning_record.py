from sqlalchemy import Column, Text, DateTime, func, Integer, Boolean, ForeignKey
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship
import uuid

from app.database.session import Base


class LearningRecord(Base):
    __tablename__ = "learning_records"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id"), nullable=False, index=True)
    problem_id = Column(UUID(as_uuid=True), ForeignKey("problems.id"), nullable=False, index=True)
    status = Column(Text, nullable=False, server_default="not_attempted")
    independent_attempt = Column(Boolean, nullable=False, default=False)
    hint_count = Column(Integer, nullable=False, default=0)
    user_notes = Column(Text, nullable=True)
    confidence_rating = Column(Integer, nullable=True)
    last_attempted_at = Column(DateTime(timezone=True), nullable=True)
    next_revision_at = Column(DateTime(timezone=True), nullable=True)
    external_verified = Column(Boolean, nullable=False, default=False)
    external_submission_id = Column(Text, nullable=True)
    external_verified_at = Column(DateTime(timezone=True), nullable=True)
    external_metadata = Column(JSONB, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    user = relationship("Profile", back_populates="learning_records")
    problem = relationship("Problem")
