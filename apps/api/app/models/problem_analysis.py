from sqlalchemy import Column, Text, DateTime, func, ForeignKey
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship
import uuid

from app.database.session import Base


class ProblemAnalysis(Base):
    __tablename__ = "problem_analyses"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    problem_id = Column(UUID(as_uuid=True), ForeignKey("problems.id"), nullable=False, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id"), nullable=False, index=True)
    analysis = Column(JSONB, nullable=False, default=dict)
    model = Column(Text, nullable=True)
    provider = Column(Text, nullable=True)
    prompt_version = Column(Text, nullable=False, server_default="v1")
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    problem = relationship("Problem", back_populates="analyses")
    user = relationship("Profile", back_populates="problem_analyses")
