"""API routes for advanced testing: boundary, randomized, differential."""
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, HTTPException, status, Depends
from pydantic import BaseModel, Field, field_validator, model_validator
from app.api.deps import DbSession, CurrentUser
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


@router.post("/boundary", response_model=List[Dict[str, Any]])
async def generate_boundary_tests(
    request: BoundaryRequest,
    current_user: CurrentUser,
):
    """Generate boundary/edge-case test inputs."""
    gen = BoundaryGenerator()
    tests = []

    for val in gen.integer_boundaries(request.min_val, request.max_val):
        tests.append({"input_data": val, "test_type": "boundary"})
    for val in gen.string_boundaries(request.max_len):
        tests.append({"input_data": val, "test_type": "boundary"})
    for val in gen.array_boundaries(request.max_len, request.min_val, request.max_val):
        tests.append({"input_data": val, "test_type": "boundary"})

    return tests


@router.post("/randomized", response_model=List[Dict[str, Any]])
async def generate_randomized_tests(
    request: RandomizedRequest,
    current_user: CurrentUser,
):
    """Generate randomized test inputs within constraints."""
    gen = RandomizedGenerator(seed=request.seed)
    tests = []
    count_range = tuple(request.count_range) if request.count_range else (1, 100)

    for _ in range(request.count):
        tests.append({
            "input_data": gen.random_array(request.min_val, request.max_val, count_range),
            "test_type": "randomized",
        })

    return tests


@router.post("/suite", response_model=Dict[str, List[Dict[str, Any]]])
async def generate_test_suite_endpoint(
    request: TestSuiteRequest,
    current_user: CurrentUser,
):
    """Generate a complete test suite (sample + boundary + randomized)."""
    return generate_test_suite(
        problem_title=request.problem_title,
        constraints=request.constraints,
        examples=request.examples,
        num_randomized=request.num_randomized,
        seed=request.seed,
    )


@router.post("/differential", response_model=Dict[str, Any])
async def run_differential_test(
    request: DifferentialRequest,
    current_user: CurrentUser,
):
    """Run differential testing: generate inputs and compare two implementations.

    Note: This endpoint generates inputs and returns them for the client to run
    against both implementations. The comparison logic is provided client-side
    since code execution is handled separately through the execution sandbox.
    """
    gen = RandomizedGenerator(seed=request.seed)
    tester = DifferentialTester(seed=request.seed)

    inputs = tester.generate_inputs(
        request.num_cases,
        gen,
        request.min_val,
        request.max_val,
    )

    return {
        "inputs": inputs,
        "num_cases": len(inputs),
        "description": "Run these inputs through both brute-force and optimized implementations "
                       "using the execution sandbox, then compare outputs.",
    }
