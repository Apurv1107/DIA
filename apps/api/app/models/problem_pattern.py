from sqlalchemy import Column, Text, DateTime, func, Numeric, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
import uuid

from app.database.session import Base


class ProblemPattern(Base):
    __tablename__ = "problem_patterns"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    problem_id = Column(UUID(as_uuid=True), ForeignKey("problems.id"), nullable=False, index=True)
    pattern_id = Column(UUID(as_uuid=True), ForeignKey("patterns.id"), nullable=False, index=True)
    confidence_score = Column(Numeric(3, 2), nullable=False, default=0.00)
    reasoning = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    problem = relationship("Problem", back_populates="patterns")
    pattern = relationship("Pattern", back_populates="problem_associations")
