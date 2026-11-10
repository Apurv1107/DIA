"""API routes for advanced testing: boundary, randomized, differential."""
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, HTTPException, status, Depends
from pydantic import BaseModel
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
    min_val: Optional[int] = -10**9
    max_val: Optional[int] = 10**9
    max_len: Optional[int] = 100


class RandomizedRequest(BaseModel):
    count: Optional[int] = 20
    min_val: Optional[int] = -1000
    max_val: Optional[int] = 1000
    count_range: Optional[List[int]] = [1, 100]
    seed: Optional[int] = 42


class TestSuiteRequest(BaseModel):
    problem_title: str
    constraints: Optional[list] = []
    examples: Optional[list] = []
    num_randomized: Optional[int] = 20
    seed: Optional[int] = 42


class DifferentialRequest(BaseModel):
    num_cases: Optional[int] = 50
    min_val: Optional[int] = -1000
    max_val: Optional[int] = 1000
    seed: Optional[int] = 42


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
