from sqlalchemy import Column, Text, DateTime, func, Integer, ForeignKey
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship
import uuid

from app.database.session import Base


class Problem(Base):
    __tablename__ = "problems"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id"), nullable=False, index=True)
    title = Column(Text, nullable=False)
    platform = Column(Text, nullable=True)
    problem_url = Column(Text, nullable=True)
    description = Column(Text, nullable=False)
    difficulty = Column(Text, nullable=True)
    constraints = Column(JSONB, nullable=False, default=list)
    examples = Column(JSONB, nullable=False, default=list)
    tags = Column(JSONB, nullable=False, default=list)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    user = relationship("Profile", back_populates="problems")
    analyses = relationship("ProblemAnalysis", back_populates="problem", cascade="all, delete-orphan")
    patterns = relationship("ProblemPattern", back_populates="problem", cascade="all, delete-orphan")
    solutions = relationship("Solution", back_populates="problem", cascade="all, delete-orphan")
    test_cases = relationship("TestCase", back_populates="problem", cascade="all, delete-orphan")
