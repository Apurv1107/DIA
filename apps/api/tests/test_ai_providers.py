"""Phase 2: AI provider and agent schema tests."""
from app.providers.manager import ProviderManager
from app.providers.base import LLMProvider, LLMResponse, LLMError
from app.providers.groq import GroqProvider
from app.providers.gemini import GeminiProvider
from app.providers.openrouter import OpenRouterProvider
from app.agents.schemas import (
    ProblemAnalysisOutput,
    PatternDetectionOutput,
    SolutionGenerationOutput,
    ComplexityAnalysisOutput,
    ExplanationOutput,
    LearningRecommendationOutput,
    SolutionApproach,
)
from app.core.config import settings


def test_provider_manager_initializes():
    """Provider manager should initialize with configured keys."""
    pm = ProviderManager()
    available = pm.get_available()
    assert isinstance(available, list)
    # At least Groq or Gemini should be configured
    assert len(available) >= 1, "At least one AI provider should be configured"
    print(f"PASS: Provider manager initialized with providers: {available}")


def test_primary_provider():
    """Primary provider should be Groq if configured."""
    pm = ProviderManager()
    primary = pm.get_primary()
    if settings.GROQ_API_KEY:
        assert primary is not None
        assert isinstance(primary, GroqProvider)
        assert primary.name == "groq"
        print(f"PASS: Primary provider is Groq (model: {primary.model})")
    else:
        print("SKIP: Groq API key not configured")


def test_fallback_provider():
    """Fallback provider should be Gemini if configured."""
    pm = ProviderManager()
    fallback = pm.get_fallback()
    if settings.GEMINI_API_KEY:
        assert fallback is not None
        assert isinstance(fallback, GeminiProvider)
        assert fallback.name == "gemini"
        print(f"PASS: Fallback provider is Gemini (model: {fallback.model})")
    else:
        print("SKIP: Gemini API key not configured")


def test_problem_analysis_schema():
    """ProblemAnalysisOutput schema should validate correctly."""
    data = ProblemAnalysisOutput(
        objective="Find two numbers that sum to target",
        inputs="Array of integers and target integer",
        outputs="Indices of the two numbers",
        constraints=["O(n^2) time limit", "Array length up to 10^4"],
        edge_cases=["Empty array", "No solution exists", "Negative numbers"],
        observations=["Hash map can provide O(n) lookup"],
        difficulty_assessment="easy",
    )
    assert data.objective == "Find two numbers that sum to target"
    assert data.difficulty_assessment == "easy"
    assert len(data.edge_cases) == 3
    print("PASS: ProblemAnalysisOutput schema validates")


def test_pattern_detection_schema():
    """PatternDetectionOutput schema should validate correctly."""
    data = PatternDetectionOutput(
        primary_pattern="Hash Table",
        secondary_patterns=["Array"],
        candidate_algorithms=["Two-pass hash map", "One-pass hash map"],
        data_structures=["Hash Map", "Array"],
        confidence_score=0.95,
        reasoning="Problem requires finding pairs that sum to target — classic hash map use case",
    )
    assert data.primary_pattern == "Hash Table"
    assert data.confidence_score == 0.95
    assert 0.0 <= data.confidence_score <= 1.0
    print("PASS: PatternDetectionOutput schema validates")


def test_solution_schema():
    """SolutionGenerationOutput schema should validate correctly."""
    approach = SolutionApproach(
        approach_type="brute_force",
        description="Check all pairs",
        algorithm_steps=["Iterate i from 0 to n-1", "Iterate j from i+1 to n-1", "Check if nums[i] + nums[j] == target"],
        python_code="def two_sum(nums, target):\n    for i in range(len(nums)):\n        for j in range(i+1, len(nums)):\n            if nums[i] + nums[j] == target:\n                return [i, j]\n    return []",
        cpp_code="vector<int> twoSum(vector<int>& nums, int target) {\n    for (int i = 0; i < nums.size(); i++) {\n        for (int j = i+1; j < nums.size(); j++) {\n            if (nums[i] + nums[j] == target) return {i, j};\n        }\n    }\n    return {};\n}",
        time_complexity="O(n^2)",
        space_complexity="O(1)",
        correctness_notes="Checks all possible pairs, guaranteed to find solution if it exists",
        trade_offs="Simple but inefficient for large inputs",
    )
    output = SolutionGenerationOutput(approaches=[approach])
    assert len(output.approaches) == 1
    assert output.approaches[0].approach_type == "brute_force"
    assert output.approaches[0].time_complexity == "O(n^2)"
    print("PASS: SolutionGenerationOutput schema validates")


def test_complexity_schema():
    """ComplexityAnalysisOutput schema should validate correctly."""
    data = ComplexityAnalysisOutput(
        time_complexity="O(n) — single pass through array",
        space_complexity="O(n) — hash map stores up to n entries",
        bottlenecks=["Hash map memory usage"],
        constraint_compatibility="O(n) time fits within typical 1-2 second limit for n <= 10^4",
        trade_offs="Trades space for time compared to brute force",
        optimization_opportunities=["Early termination when solution found"],
    )
    assert data.time_complexity == "O(n) — single pass through array"
    assert data.space_complexity == "O(n) — hash map stores up to n entries"
    print("PASS: ComplexityAnalysisOutput schema validates")


def test_explanation_schema():
    """ExplanationOutput schema should validate correctly."""
    data = ExplanationOutput(
        algorithm_explanation="Use a hash map to store each number's index as we iterate",
        step_by_step=["Create empty hash map", "Iterate through array", "Check if complement exists in map", "If found, return indices", "Otherwise, store current number in map"],
        dry_run="Input: nums=[2,7,11,15], target=9 → Step 1: map={}, i=0, num=2, complement=7 not in map → store {2:0} → Step 2: i=1, num=7, complement=2 found at index 0 → return [0,1]",
        correctness_reasoning="If a solution exists, the complement of each element must have been seen before or will be seen after. The hash map ensures O(1) lookup.",
        optimization_reasoning="Hash map reduces lookup from O(n) to O(1), making overall complexity O(n) instead of O(n^2)",
        real_world_applications=["Database indexing", "Caching systems", "Symbol tables in compilers"],
    )
    assert data.algorithm_explanation.startswith("Use a hash map")
    assert len(data.step_by_step) == 5
    assert len(data.real_world_applications) == 3
    print("PASS: ExplanationOutput schema validates")


def test_learning_recommendation_schema():
    """LearningRecommendationOutput schema should validate correctly."""
    data = LearningRecommendationOutput(
        related_problems=["3Sum", "4Sum", "Two Sum II"],
        weak_patterns=["Two Pointers"],
        revision_tasks=["Practice Two Sum variations"],
        next_objectives=["Master hash map patterns"],
    )
    assert len(data.related_problems) == 3
    assert "Two Pointers" in data.weak_patterns
    print("PASS: LearningRecommendationOutput schema validates")


def test_llm_error():
    """LLMError should capture provider, status code, and retryable flag."""
    err = LLMError("Rate limited", provider="groq", status_code=429, retryable=True)
    assert err.provider == "groq"
    assert err.status_code == 429
    assert err.retryable is True
    print("PASS: LLMError captures all fields")


def test_llm_response():
    """LLMResponse should capture content, model, provider, and usage."""
    resp = LLMResponse(
        content='{"key": "value"}',
        model="llama-3.1-8b-instant",
        provider="groq",
        input_tokens=100,
        output_tokens=50,
    )
    assert resp.content == '{"key": "value"}'
    assert resp.provider == "groq"
    assert resp.input_tokens == 100
    assert resp.output_tokens == 50
    print("PASS: LLMResponse captures all fields")
