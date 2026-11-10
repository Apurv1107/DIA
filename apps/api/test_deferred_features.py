"""Tests for deferred features completed before Phase 5.

Covers:
- Remote code execution sandbox
- Platform URL ingestion (LeetCode/CodeChef detection)
- Advanced randomized testing (boundary, randomized, differential)
- Multi-agent collaboration context
"""

import pytest
from app.execution.sandbox import _docker_available, ExecutionResult, execute_code
from app.ingestion.platform_detector import detect_platform, is_supported_platform
from app.testing.generator import (
    BoundaryGenerator,
    RandomizedGenerator,
    DifferentialTester,
    generate_test_suite,
)
from app.services.context import OrchestrationContext


# ---------------------------------------------------------------------------
# Execution Sandbox Tests
# ---------------------------------------------------------------------------

def test_docker_available():
    """Report whether Docker daemon is accessible for sandbox execution."""
    available = _docker_available()
    print(f"Docker daemon available: {available}")
    # Don't fail if Docker daemon isn't running — sandbox tests are skipped accordingly
    assert isinstance(available, bool)


def test_execution_result_serialization():
    """Test ExecutionResult.to_dict() produces correct output."""
    result = ExecutionResult(
        status="success",
        stdout="42",
        stderr="",
        execution_time_ms=150,
        memory_usage_kb=10240,
        exit_code=0,
    )
    d = result.to_dict()
    assert d["status"] == "success"
    assert d["stdout"] == "42"
    assert d["execution_time_ms"] == 150
    assert d["exit_code"] == 0
    print("PASS: ExecutionResult serialization works")


def test_unsupported_language():
    """Test that unsupported languages return sandbox_error."""
    result = execute_code("print('hello')", language="java")
    assert result.status == "sandbox_error"
    assert "Unsupported language" in result.error
    print("PASS: Unsupported language returns sandbox_error")


# ---------------------------------------------------------------------------
# Docker-dependent execution tests (skipped if Docker unavailable)
# ---------------------------------------------------------------------------

pytest_docker = pytest.mark.skipif(
    not _docker_available(), reason="Docker not available for sandbox execution"
)


@pytest_docker
def test_python_execution_sandbox():
    """Test actual Python code execution in Docker sandbox."""
    result = execute_code(
        source_code="print(int(input()) + int(input()))",
        language="python",
        test_input="3\n5\n",
        timeout=10,
    )
    assert result.status == "success", f"Expected success, got {result.status}: {result.error}"
    assert "8" in result.stdout
    print(f"PASS: Python sandbox execution works (stdout: {result.stdout.strip()})")


@pytest_docker
def test_python_timeout_sandbox():
    """Test that infinite loops are terminated by timeout."""
    result = execute_code(
        source_code="while True: pass",
        language="python",
        timeout=3,
    )
    assert result.status == "timeout", f"Expected timeout, got {result.status}"
    print("PASS: Python timeout enforcement works")


# ---------------------------------------------------------------------------
# Platform Detection Tests
# ---------------------------------------------------------------------------

def test_leetcode_url_detection():
    """Test LeetCode URL detection."""
    info = detect_platform("https://leetcode.com/problems/two-sum/")
    assert info.platform == "leetcode"
    assert info.confidence > 0
    assert info.problem_identifier == "two-sum"
    assert is_supported_platform("https://leetcode.com/problems/two-sum/") is True
    print("PASS: LeetCode URL detection works")


def test_codechef_url_detection():
    """Test CodeChef URL detection."""
    info = detect_platform("https://www.codechef.com/problems/SUMTRIAN")
    assert info.platform == "codechef"
    assert info.confidence > 0
    assert info.problem_identifier == "SUMTRIAN"
    assert is_supported_platform("https://www.codechef.com/problems/SUMTRIAN") is True
    print("PASS: CodeChef URL detection works")


def test_unsupported_url_detection():
    """Test that unsupported URLs return 'unknown' platform."""
    info = detect_platform("https://example.com/problem/123")
    assert info.platform == "unknown"
    assert is_supported_platform("https://example.com/problem/123") is False
    print("PASS: Unsupported URL detection works")


# ---------------------------------------------------------------------------
# Testing Infrastructure Tests
# ---------------------------------------------------------------------------

def test_boundary_generator():
    """Test boundary value generation."""
    gen = BoundaryGenerator()
    ints = gen.integer_boundaries(-100, 100)
    assert "-100" in ints
    assert "100" in ints
    assert "0" in ints

    strings = gen.string_boundaries(10)
    assert "" in strings
    assert "a" in strings

    arrays = gen.array_boundaries(10)
    assert "[]" in arrays
    print("PASS: Boundary generator works")


def test_randomized_generator():
    """Test randomized input generation."""
    gen = RandomizedGenerator(seed=42)
    arr = gen.random_array(-100, 100, (1, 10))
    parts = arr.split()
    assert 1 <= len(parts) <= 10
    for p in parts:
        assert -100 <= int(p) <= 100

    s = gen.random_string(5, 5)
    assert len(s) == 5
    print("PASS: Randomized generator works")


def test_differential_tester():
    """Test differential testing comparison."""
    tester = DifferentialTester(seed=42)

    def impl_a(s):
        nums = [int(x) for x in s.split()]
        return str(sum(nums))

    def impl_b(s):
        nums = [int(x) for x in s.split()]
        return str(sum(nums))

    inputs = ["1 2 3", "4 5 6", "10 20 30"]
    results = tester.compare_implementations(impl_a, impl_b, inputs)

    assert results["total"] == 3
    assert results["matches"] == 3
    assert results["mismatches"] == 0
    assert results["errors"] == 0
    print("PASS: Differential tester works (matching implementations)")


def test_differential_tester_mismatch():
    """Test differential testing detects mismatches."""
    tester = DifferentialTester(seed=42)

    def impl_a(s):
        nums = [int(x) for x in s.split()]
        return str(sum(nums))

    def impl_b(s):
        nums = [int(x) for x in s.split()]
        return str(len(nums))  # Different implementation

    inputs = ["1 2 3", "4 5 6"]
    results = tester.compare_implementations(impl_a, impl_b, inputs)

    assert results["matches"] == 0
    assert results["mismatches"] == 2
    assert len(results["mismatch_details"]) == 2
    print("PASS: Differential tester detects mismatches")


def test_generate_test_suite():
    """Test complete test suite generation."""
    suite = generate_test_suite(
        problem_title="Two Sum",
        constraints=["1 <= nums.length <= 10^4"],
        examples=[{"input": "[2,7,11,15]", "expected_output": "[0,1]"}],
        num_randomized=5,
        seed=42,
    )

    assert "sample" in suite
    assert "boundary" in suite
    assert "randomized" in suite

    assert len(suite["sample"]) == 1
    assert suite["sample"][0]["is_public_example"] is True
    assert len(suite["boundary"]) > 0
    assert len(suite["randomized"]) == 5

    for tc in suite["randomized"]:
        assert tc["test_type"] == "randomized"
        assert tc["is_public_example"] is False

    print("PASS: Test suite generation works")


# ---------------------------------------------------------------------------
# Orchestration Context Tests
# ---------------------------------------------------------------------------

def test_orchestration_context():
    """Test OrchestrationContext initialization and hint passing."""
    ctx = OrchestrationContext()
    assert ctx.analysis is None
    assert ctx.pattern_detection is None
    assert ctx.solutions is None
    assert ctx.hints == {}
    assert ctx.skip_reasons == {}
    assert ctx.retry_count == {}

    # Test hint passing
    ctx.hints["primary_pattern"] = "Sliding Window"
    ctx.skip_reasons["complexity_analyzer"] = "No solutions"
    ctx.retry_count["pattern_detector"] = 1

    assert ctx.hints["primary_pattern"] == "Sliding Window"
    assert "complexity_analyzer" in ctx.skip_reasons
    assert ctx.retry_count["pattern_detector"] == 1
    print("PASS: Orchestration context works")
