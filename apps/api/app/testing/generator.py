"""Advanced test case generation: boundary, randomized, and differential testing.

Generates test cases for validating AI-generated solutions:
- Boundary cases: edge inputs (empty, single element, max/min values, etc.)
- Randomized cases: random inputs within constraints
- Differential testing: compares two implementations on generated inputs
"""

import random
import string
import logging
from typing import List, Dict, Any, Optional, Tuple
from dataclasses import dataclass

logger = logging.getLogger(__name__)


@dataclass
class TestCase:
    """A single test case."""
    input_data: str
    expected_output: Optional[str] = None
    test_type: str = "sample"  # sample, boundary, randomized
    is_public_example: bool = False


class BoundaryGenerator:
    """Generates boundary/edge-case test inputs."""

    @staticmethod
    def integer_boundaries(min_val: int = -10**9, max_val: int = 10**9) -> List[str]:
        """Generate boundary values for integer inputs."""
        return [
            str(min_val),
            str(max_val),
            "0",
            "1",
            "-1",
            str(min_val + 1),
            str(max_val - 1),
        ]

    @staticmethod
    def string_boundaries(max_len: int = 100) -> List[str]:
        """Generate boundary values for string inputs."""
        return [
            "",  # empty string
            "a",  # single char
            " " * max_len,  # max length spaces
            "a" * max_len,  # max length chars
            " ",  # single space
        ]

    @staticmethod
    def array_boundaries(max_len: int = 100, min_val: int = -1000, max_val: int = 1000) -> List[str]:
        """Generate boundary values for array inputs."""
        return [
            "[]",  # empty array
            f"[{min_val}]",  # single min element
            f"[{max_val}]",  # single max element
            f"[0]",  # single zero
            f"[{','.join(['0'] * max_len)}]",  # max length zeros
            f"[{','.join([str(min_val)] * max_len)}]",  # max length min values
        ]


class RandomizedGenerator:
    """Generates randomized test inputs within constraints."""

    def __init__(self, seed: Optional[int] = None):
        self.rng = random.Random(seed)

    def random_integers(
        self,
        count: int,
        min_val: int,
        max_val: int,
        count_range: Tuple[int, int] = (1, 100),
    ) -> str:
        """Generate a random list of integers."""
        n = self.rng.randint(*count_range)
        values = [self.rng.randint(min_val, max_val) for _ in range(n)]
        return " ".join(str(v) for v in values)

    def random_string(
        self,
        min_len: int = 1,
        max_len: int = 100,
        alphabet: str = string.ascii_lowercase,
    ) -> str:
        """Generate a random string."""
        length = self.rng.randint(min_len, max_len)
        return "".join(self.rng.choice(alphabet) for _ in range(length))

    def random_array(
        self,
        min_val: int = -1000,
        max_val: int = 1000,
        count_range: Tuple[int, int] = (1, 100),
    ) -> str:
        """Generate a random array as space-separated integers."""
        return self.random_integers(
            count_range[1], min_val, max_val, count_range
        )


class DifferentialTester:
    """Differential testing: compares two implementations on generated inputs.

    Useful for validating an optimized solution against a brute-force reference.
    """

    def __init__(self, seed: Optional[int] = None):
        self.rng = random.Random(seed)

    def generate_inputs(
        self,
        num_cases: int,
        generator: RandomizedGenerator,
        min_val: int = -1000,
        max_val: int = 1000,
    ) -> List[str]:
        """Generate multiple randomized inputs."""
        return [
            generator.random_array(min_val, max_val)
            for _ in range(num_cases)
        ]

    def compare_implementations(
        self,
        impl_a_func,
        impl_b_func,
        inputs: List[str],
    ) -> Dict[str, Any]:
        """Run both implementations on each input and compare outputs.

        Args:
            impl_a_func: First implementation function (input_str -> output_str).
            impl_b_func: Second implementation function (input_str -> output_str).
            inputs: List of input strings.

        Returns:
            Dict with match count, mismatch count, and mismatch details.
        """
        results = {
            "total": len(inputs),
            "matches": 0,
            "mismatches": 0,
            "errors": 0,
            "mismatch_details": [],
        }

        for i, input_data in enumerate(inputs):
            try:
                output_a = impl_a_func(input_data)
            except Exception as e:
                results["errors"] += 1
                results["mismatch_details"].append({
                    "case": i,
                    "input": input_data,
                    "error_a": str(e),
                })
                continue

            try:
                output_b = impl_b_func(input_data)
            except Exception as e:
                results["errors"] += 1
                results["mismatch_details"].append({
                    "case": i,
                    "input": input_data,
                    "error_b": str(e),
                })
                continue

            if output_a.strip() == output_b.strip():
                results["matches"] += 1
            else:
                results["mismatches"] += 1
                results["mismatch_details"].append({
                    "case": i,
                    "input": input_data,
                    "output_a": output_a,
                    "output_b": output_b,
                })

        return results


def generate_test_suite(
    problem_title: str,
    constraints: list,
    examples: list,
    num_randomized: int = 20,
    seed: Optional[int] = 42,
) -> Dict[str, List[Dict[str, Any]]]:
    """Generate a complete test suite for a problem.

    Args:
        problem_title: Title of the problem (for context).
        constraints: List of constraint strings from the problem.
        examples: List of example dicts with input/expected_output.
        num_randomized: Number of randomized test cases to generate.
        seed: Random seed for reproducibility.

    Returns:
        Dict with "sample", "boundary", "randomized" test cases.
    """
    suite = {
        "sample": [],
        "boundary": [],
        "randomized": [],
    }

    # Sample test cases from examples
    for i, example in enumerate(examples):
        suite["sample"].append({
            "input_data": example.get("input", ""),
            "expected_output": example.get("expected_output", ""),
            "test_type": "sample",
            "is_public_example": True,
        })

    # Boundary test cases
    boundary_gen = BoundaryGenerator()
    boundary_inputs = boundary_gen.integer_boundaries() + boundary_gen.array_boundaries()
    for i, inp in enumerate(boundary_inputs):
        suite["boundary"].append({
            "input_data": inp,
            "expected_output": None,  # To be filled by reference solution
            "test_type": "boundary",
            "is_public_example": False,
        })

    # Randomized test cases
    rand_gen = RandomizedGenerator(seed=seed)
    for i in range(num_randomized):
        suite["randomized"].append({
            "input_data": rand_gen.random_array(),
            "expected_output": None,
            "test_type": "randomized",
            "is_public_example": False,
        })

    return suite
