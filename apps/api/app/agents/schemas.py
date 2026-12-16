"""Pydantic schemas for structured AI agent outputs.

All agents return structured JSON that is validated against these schemas
before being persisted to the database.
"""

from typing import List, Optional
from pydantic import BaseModel, Field


# =====================================================================
# Problem Analyzer
# =====================================================================

class ProblemAnalysisOutput(BaseModel):
    """Structured output from the Problem Analyzer."""
    objective: str = Field(..., description="What the problem is asking to solve")
    inputs: str = Field(..., description="Input format and characteristics")
    outputs: str = Field(..., description="Output format and characteristics")
    constraints: List[str] = Field(default_factory=list, description="Key constraints identified")
    edge_cases: List[str] = Field(default_factory=list, description="Important edge cases")
    observations: List[str] = Field(default_factory=list, description="Important observations")
    difficulty_assessment: str = Field(..., description="Assessed difficulty: easy/medium/hard")


# =====================================================================
# Pattern Detector
# =====================================================================

class PatternDetectionOutput(BaseModel):
    """Structured output from the Pattern Detector."""
    primary_pattern: str = Field(..., description="Primary DSA pattern")
    secondary_patterns: List[str] = Field(default_factory=list, description="Secondary patterns")
    candidate_algorithms: List[str] = Field(default_factory=list, description="Candidate algorithms")
    data_structures: List[str] = Field(default_factory=list, description="Relevant data structures")
    confidence_score: float = Field(..., ge=0.0, le=1.0, description="Confidence in pattern identification")
    reasoning: str = Field(..., description="Reasoning for pattern selection")


# =====================================================================
# Solution Generator
# =====================================================================

class SolutionApproach(BaseModel):
    """A single solution approach."""
    approach_type: str = Field(..., description="brute_force / optimized / optimal")
    description: str = Field(..., description="High-level description of the approach")
    bottleneck: str = Field(
        default="",
        description="What specific repeated work or memory bottleneck limits this stage (or 'Optimal bound reached' for optimal)",
    )
    mental_leap: str = Field(
        default="",
        description="The Socratic question or key observation that teaches a student how to jump from this stage to the next better approach",
    )
    algorithm_steps: List[str] = Field(default_factory=list, description="Step-by-step algorithm")
    python_code: str = Field(..., description="Python implementation")
    cpp_code: str = Field(..., description="C++ implementation")
    rust_code: str = Field(default="", description="Idiomatic Rust implementation")
    time_complexity: str = Field(..., description="Time complexity (Big O)")
    space_complexity: str = Field(..., description="Space complexity (Big O)")
    correctness_notes: str = Field(..., description="Why this approach is correct")
    trade_offs: str = Field(..., description="Trade-offs compared to other approaches")


class SolutionGenerationOutput(BaseModel):
    """Structured output from the Solution Generator."""
    approaches: List[SolutionApproach] = Field(..., description="Generated solution approaches")


# =====================================================================
# Complexity Analyzer
# =====================================================================

class ComplexityAnalysisOutput(BaseModel):
    """Structured output from the Complexity Analyzer."""
    time_complexity: str = Field(..., description="Time complexity analysis")
    space_complexity: str = Field(..., description="Space complexity analysis")
    bottlenecks: List[str] = Field(default_factory=list, description="Performance bottlenecks")
    constraint_compatibility: str = Field(..., description="Whether complexity fits constraints")
    trade_offs: str = Field(..., description="Complexity trade-offs discussed")
    optimization_opportunities: List[str] = Field(default_factory=list, description="Possible optimizations")


# =====================================================================
# Explanation Generator
# =====================================================================

class ExplanationOutput(BaseModel):
    """Structured output from the Explanation Generator."""
    algorithm_explanation: str = Field(..., description="Plain-language algorithm explanation")
    step_by_step: List[str] = Field(..., description="Step-by-step walkthrough")
    dry_run: str = Field(..., description="Dry run with example input")
    correctness_reasoning: str = Field(..., description="Formal correctness argument")
    optimization_reasoning: str = Field(..., description="Why optimizations improve performance")
    real_world_applications: List[str] = Field(default_factory=list, description="Real-world engineering applications")


# =====================================================================
# Learning Recommender
# =====================================================================

class LearningRecommendationOutput(BaseModel):
    """Structured output from the Learning Recommender."""
    related_problems: List[str] = Field(default_factory=list, description="Related problem titles")
    weak_patterns: List[str] = Field(default_factory=list, description="Patterns needing review")
    revision_tasks: List[str] = Field(default_factory=list, description="Suggested revision tasks")
    next_objectives: List[str] = Field(default_factory=list, description="Next learning objectives")


class Stage1StrategyOutput(BaseModel):
    """Consolidated Stage 1 output: problem analysis + pattern detection + study recommendations."""

    problem_analysis: ProblemAnalysisOutput
    pattern_detection: PatternDetectionOutput
    recommendations: LearningRecommendationOutput


class Stage2SynthesisOutput(BaseModel):
    """Consolidated Stage 2 output: 3-tier code solutions + complexity + walkthrough explanation."""

    approaches: List[SolutionApproach] = Field(..., description="brute_force, optimized, optimal solutions")
    complexity: ComplexityAnalysisOutput
    explanation: ExplanationOutput
