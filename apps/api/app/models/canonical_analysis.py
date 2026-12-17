from sqlalchemy import Column, DateTime, Integer, String, func
from sqlalchemy.dialects.postgresql import JSONB

from app.database.session import Base


class CanonicalAnalysis(Base):
    """Shared global cache of verified v2 DSA analyses keyed by normalized platform+id or problem hash."""

    __tablename__ = "canonical_analyses"

    canonical_key = Column(String(160), primary_key=True)
    platform = Column(String(64), nullable=True, index=True)
    problem_identifier = Column(String(160), nullable=True)
    prompt_version = Column(String(32), nullable=False, default="v2")
    analysis_json = Column(JSONB, nullable=False, default=dict)
    provider = Column(String(100), nullable=True)
    model = Column(String(150), nullable=True)
    hit_count = Column(Integer, nullable=False, default=0, server_default="0")
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)
