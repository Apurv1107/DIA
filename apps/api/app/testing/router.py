"""API routes for advanced testing: boundary, randomized, differential."""
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, HTTPException, Request, status, Depends
from pydantic import BaseModel, Field, field_validator, model_validator
from app.api.deps import DbSession, CurrentUser
from app.core.rate_limit import limiter
from app.testing.generator import (
    BoundaryGenerator,
    RandomizedGenerator,
    DifferentialTester,
    generate_test_suite,
    TestCase,
)

router = APIRouter(prefix="/api/v1/testing", tags=["testing"])


class BoundaryRequest(BaseModel):
    min_val: int = Field(default=-10**9, ge=-10**12, le=10**12)
    max_val: int = Field(default=10**9, ge=-10**12, le=10**12)
    max_len: int = Field(default=100, ge=1, le=500)

    @model_validator(mode="after")
    def validate_min_max(self) -> "BoundaryRequest":
        if self.min_val > self.max_val:
            raise ValueError("min_val must be <= max_val")
        return self


class RandomizedRequest(BaseModel):
    count: int = Field(default=20, ge=1, le=200)
    min_val: int = Field(default=-1000, ge=-10**9, le=10**9)
    max_val: int = Field(default=1000, ge=-10**9, le=10**9)
    count_range: List[int] = Field(default=[1, 100], min_length=2, max_length=2)
    seed: int = Field(default=42, ge=0, le=2**31 - 1)

    @field_validator("count_range")
    @classmethod
    def validate_count_range_bounds(cls, v: List[int]) -> List[int]:
        lo, hi = v[0], v[1]
        if lo < 1 or hi > 500 or lo > hi:
            raise ValueError("count_range elements must satisfy 1 <= min <= max <= 500")
        return v

    @model_validator(mode="after")
    def validate_total_work_bounds(self) -> "RandomizedRequest":
        if self.min_val > self.max_val:
            raise ValueError("min_val must be <= max_val")
        if self.count * self.count_range[1] > 25_000:
            raise ValueError("Total generated elements (count * max_len) cannot exceed 25,000")
        return self


class TestSuiteRequest(BaseModel):
    problem_title: str = Field(..., min_length=1, max_length=300)
    constraints: List[Any] = Field(default_factory=list, max_length=50)
    examples: List[Any] = Field(default_factory=list, max_length=20)
    num_randomized: int = Field(default=20, ge=1, le=200)
    seed: int = Field(default=42, ge=0, le=2**31 - 1)


class DifferentialRequest(BaseModel):
    num_cases: int = Field(default=50, ge=1, le=200)
    min_val: int = Field(default=-1000, ge=-10**9, le=10**9)
    max_val: int = Field(default=1000, ge=-10**9, le=10**9)
    seed: int = Field(default=42, ge=0, le=2**31 - 1)

    @model_validator(mode="after")
    def validate_min_max(self) -> "DifferentialRequest":
        if self.min_val > self.max_val:
            raise ValueError("min_val must be <= max_val")
        return self


@router.post("/boundary", response_model=List[Dict[str, Any]])
@limiter.limit("10/minute")
async def generate_boundary_tests(
    request: Request,
    payload: BoundaryRequest,
    current_user: CurrentUser,
):
    """Generate boundary/edge-case test inputs."""
    gen = BoundaryGenerator()
    tests = []

    for val in gen.integer_boundaries(payload.min_val, payload.max_val):
        tests.append({"input_data": val, "test_type": "boundary"})
    for val in gen.string_boundaries(payload.max_len):
        tests.append({"input_data": val, "test_type": "boundary"})
    for val in gen.array_boundaries(payload.max_len, payload.min_val, payload.max_val):
        tests.append({"input_data": val, "test_type": "boundary"})

    return tests


@router.post("/randomized", response_model=List[Dict[str, Any]])
@limiter.limit("10/minute")
async def generate_randomized_tests(
    request: Request,
    payload: RandomizedRequest,
    current_user: CurrentUser,
):
    """Generate randomized test inputs within constraints."""
    gen = RandomizedGenerator(seed=payload.seed)
    tests = []
    count_range = tuple(payload.count_range) if payload.count_range else (1, 100)

    for _ in range(payload.count):
        tests.append({
            "input_data": gen.random_array(payload.min_val, payload.max_val, count_range),
            "test_type": "randomized",
        })

    return tests


@router.post("/suite", response_model=Dict[str, List[Dict[str, Any]]])
@limiter.limit("10/minute")
async def generate_test_suite_endpoint(
    request: Request,
    payload: TestSuiteRequest,
    current_user: CurrentUser,
):
    """Generate a complete test suite (sample + boundary + randomized)."""
    return generate_test_suite(
        problem_title=payload.problem_title,
        constraints=payload.constraints,
        examples=payload.examples,
        num_randomized=payload.num_randomized,
        seed=payload.seed,
    )


@router.post("/differential", response_model=Dict[str, Any])
@limiter.limit("10/minute")
async def run_differential_test(
    request: Request,
    payload: DifferentialRequest,
    current_user: CurrentUser,
):
    """Run differential testing: generate inputs and compare two implementations.

    Note: This endpoint generates inputs and returns them for the client to run
    against both implementations. The comparison logic is provided client-side
    since code execution is handled separately through the execution sandbox.
    """
    gen = RandomizedGenerator(seed=payload.seed)
    tester = DifferentialTester(seed=payload.seed)

    inputs = tester.generate_inputs(
        payload.num_cases,
        gen,
        payload.min_val,
        payload.max_val,
    )

    return {
        "inputs": inputs,
        "num_cases": len(inputs),
        "description": "Run these inputs through both brute-force and optimized implementations "
                       "using the execution sandbox, then compare outputs.",
    }
