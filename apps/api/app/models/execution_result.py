from sqlalchemy import Column, Text, DateTime, func, Integer, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
import uuid

from app.database.session import Base


class ExecutionResult(Base):
    __tablename__ = "execution_results"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    solution_id = Column(UUID(as_uuid=True), ForeignKey("solutions.id"), index=True, nullable=True)
    test_case_id = Column(UUID(as_uuid=True), ForeignKey("test_cases.id"), index=True, nullable=True)
    status = Column(Text, nullable=False)
    execution_time = Column(Integer, nullable=True)
    memory_usage = Column(Integer, nullable=True)
    stdout = Column(Text, nullable=True)
    stderr = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    solution = relationship("Solution", back_populates="execution_results")
    test_case = relationship("TestCase", back_populates="execution_results")
