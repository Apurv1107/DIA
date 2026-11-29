"""Comprehensive tests for custom JWT auth, JSON agent parsing, Gemini fallback,
v2 orchestration caching/idempotency, revisions queue, and LeetCode HTML parsing.
"""

import asyncio
from uuid import uuid4
import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from fastapi.testclient import TestClient

from app.main import app
from app.database.session import SessionLocal, engine
from app.models import Profile, Problem, AgentRun, ProblemPattern
from app.agents.json_utils import parse_agent_json, strip_llm_wrappers
from app.agents.schemas import ProblemAnalysisOutput
from app.providers.base import LLMError, LLMResponse
from app.providers.gemini import GeminiProvider
from app.providers.manager import ProviderManager
from app.services.orchestration import OrchestrationService
from app.ingestion.leetcode import _html_to_text, _extract_constraints

client = TestClient(app)
_CLEANUP_EMAILS = []


@pytest.fixture(scope="module", autouse=True)
def cleanup_auth_test_users():
    yield
    if SessionLocal is not None and _CLEANUP_EMAILS:
        db = SessionLocal()
        try:
            db.query(Profile).filter(Profile.email.in_(_CLEANUP_EMAILS)).delete(synchronize_session=False)
            db.commit()
        finally:
            db.close()


# ---------------------------------------------------------------------------
# 1. JSON Wrapper Stripping & Schema Parsing
# ---------------------------------------------------------------------------

def test_strip_think_tags_and_markdown_fences():
    raw = """<think>
Let me reason about Two Sum carefully...
</think>
Here is the structured JSON:
```json
{
  "objective": "Find two indices summing to target",
  "inputs": "Array nums and integer target",
  "outputs": "Pair of indices",
  "constraints": ["2 <= n <= 10^4"],
  "edge_cases": ["Negative integers"],
  "observations": ["Use complement map"],
  "difficulty_assessment": "easy"
}
```"""
    parsed = parse_agent_json(raw, ProblemAnalysisOutput, provider="groq", agent_name="problem_analyzer")
    assert parsed.difficulty_assessment == "easy"
    assert parsed.objective == "Find two indices summing to target"


def test_parse_agent_json_marks_invalid_json_retryable():
    with pytest.raises(LLMError) as exc_info:
        parse_agent_json("not valid json {{{", ProblemAnalysisOutput, provider="groq")
    assert exc_info.value.retryable is True


# ---------------------------------------------------------------------------
# 2. Gemini Provider URL & Header Construction
# ---------------------------------------------------------------------------

def test_gemini_provider_url_and_headers():
    captured = {}

    class DummyResp:
        status_code = 200

        def json(self):
            return {
                "candidates": [{"content": {"parts": [{"text": '{"ok": true}'}]}}],
                "usageMetadata": {"promptTokenCount": 12, "candidatesTokenCount": 8},
            }

    class DummyClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            pass

        async def post(self, url, headers=None, json=None):
            captured["url"] = url
            captured["headers"] = headers
            captured["json"] = json
            return DummyResp()

    gp = GeminiProvider(api_key="test-gemini-key", model="gemini-2.5-flash")
    with patch("app.providers.gemini.httpx.AsyncClient", DummyClient):
        res = asyncio.run(gp.generate("Test prompt", schema={"type": "object"}))

    # Verify NO double models/models/ and key is sent via header, not URL
    assert captured["url"] == "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent"
    assert "key=" not in captured["url"]
    assert captured["headers"]["x-goog-api-key"] == "test-gemini-key"
    assert "responseSchema" not in captured["json"]["generationConfig"]
    assert captured["json"]["generationConfig"]["responseMimeType"] == "application/json"
    assert res.input_tokens == 12
    assert res.output_tokens == 8


# ---------------------------------------------------------------------------
# 3. LeetCode HTML & Constraints Extraction
# ---------------------------------------------------------------------------

def test_leetcode_html_and_constraints_parser():
    sample_html = """
    <p>Given an array of integers <code>nums</code> and an integer <code>target</code>.</p>
    <p><strong>Constraints:</strong></p>
    <ul>
        <li><code>2 &lt;= nums.length &lt;= 10<sup>4</sup></code></li>
        <li><code>-10<sup>9</sup> &lt;= nums[i] &lt;= 10<sup>9</sup></code></li>
    </ul>
    """
    text = _html_to_text(sample_html)
    constraints = _extract_constraints(sample_html)
    assert "Given an array of integers nums" in text
    assert len(constraints) == 2
    assert "2 <= nums.length <= 10^4" in constraints[0]


# ---------------------------------------------------------------------------
# 4. Auth Validation, Case-Insensitive Login, Revisions & Orchestration Cache
# ---------------------------------------------------------------------------

@pytest.mark.skipif(engine is None, reason="DATABASE_URL not configured")
def test_auth_validation_and_error_messages():
    unique_email = f"Authtest_{uuid4().hex[:8]}@Example.com"
    _CLEANUP_EMAILS.append(unique_email.lower())

    # Too short password -> 422
    r_short = client.post(
        "/api/v1/auth/register",
        json={"email": unique_email, "password": "123", "full_name": "Short"},
    )
    assert r_short.status_code == 422

    # Valid register (mixed case) -> stored normalized lowercase
    r_reg = client.post(
        "/api/v1/auth/register",
        json={"email": unique_email, "password": "Password123!", "full_name": "Auth Tester"},
    )
    assert r_reg.status_code == 201, r_reg.text
    assert r_reg.json()["email"] == unique_email.lower()

    # Duplicate email (different casing) -> 400 with clear detail
    r_dup = client.post(
        "/api/v1/auth/register",
        json={"email": unique_email.upper(), "password": "Password123!"},
    )
    assert r_dup.status_code == 400
    assert r_dup.json()["detail"] == "Email already registered"

    # Wrong password -> 401 with clear detail
    r_bad = client.post(
        "/api/v1/auth/login",
        json={"email": unique_email, "password": "WrongPassword!"},
    )
    assert r_bad.status_code == 401
    assert r_bad.json()["detail"] == "Incorrect email or password"

    # Case-insensitive login -> 200
    r_ok = client.post(
        "/api/v1/auth/login",
        json={"email": unique_email.upper(), "password": "Password123!"},
    )
    assert r_ok.status_code == 200
    token = r_ok.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Create problem & learning record -> verify spaced-repetition revision endpoint
    r_prob = client.post(
        "/api/v1/problems",
        json={"title": "Revision Test", "description": "Binary search test", "difficulty": "easy"},
        headers=headers,
    )
    assert r_prob.status_code == 201
    prob_id = r_prob.json()["id"]

    r_lr = client.post(
        "/api/v1/learning-records",
        json={"problem_id": prob_id, "status": "needs_revision", "confidence_rating": 2, "hint_count": 2},
        headers=headers,
    )
    assert r_lr.status_code == 201
    assert r_lr.json()["next_revision_at"] is not None

    r_single_lr = client.get(f"/api/v1/problems/{prob_id}/learning-record", headers=headers)
    assert r_single_lr.status_code == 200
    assert r_single_lr.json()["status"] == "needs_revision"

    r_rev = client.get("/api/v1/revisions?include_upcoming=false", headers=headers)
    assert r_rev.status_code == 200
    rev_items = r_rev.json()
    assert any(item["problem_id"] == prob_id and item["is_due"] is True for item in rev_items)


@pytest.mark.skipif(engine is None, reason="DATABASE_URL not configured")
def test_orchestration_v2_persistence_caching_and_pattern_idempotency():
    email = f"orch_{uuid4().hex[:8]}@example.com"
    _CLEANUP_EMAILS.append(email)
    reg = client.post("/api/v1/auth/register", json={"email": email, "password": "Password123!"})
    assert reg.status_code == 201
    user_id = reg.json()["user_id"]
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    prob = client.post(
        "/api/v1/problems",
        json={"title": "Contains Duplicate", "description": "Check duplicates in array", "difficulty": "easy"},
        headers=headers,
    ).json()
    problem_id = prob["id"]

    # Mock ProviderManager responses across all 6 agents (including duplicate pattern name to test dedup!)
    responses = [
        # 1. ProblemAnalyzer
        '{"objective":"Check duplicates","inputs":"nums","outputs":"bool","constraints":["n<=10^5"],"edge_cases":["empty"],"observations":["Hash set gives O(1) lookup"],"difficulty_assessment":"easy"}',
        # 2. PatternDetector (primary and secondary share "Hash Set" to test dedup!)
        '{"primary_pattern":"Hash Set","secondary_patterns":["Hash Set","Sorting"],"candidate_algorithms":["Hash lookup"],"data_structures":["Set"],"confidence_score":0.92,"reasoning":"Fast membership check"}',
        # 3. SolutionGenerator
        '{"approaches":[{"approach_type":"brute_force","description":"Nested loops","algorithm_steps":["Loop i","Loop j"],"python_code":"def f(a): return len(a)!=len(set(a))","cpp_code":"bool f(){return false;}","time_complexity":"O(n^2)","space_complexity":"O(1)","correctness_notes":"Checks all pairs","trade_offs":"Slow"},{"approach_type":"optimal","description":"Hash set","algorithm_steps":["Insert into set"],"python_code":"def f(a): return len(a)!=len(set(a))","cpp_code":"bool f(){return true;}","time_complexity":"O(n)","space_complexity":"O(n)","correctness_notes":"Exact","trade_offs":"Uses O(n) memory"}]}',
        # 4 & 6 (ComplexityAnalyzer & LearningRecommender)
        '{"time_complexity":"O(n)","space_complexity":"O(n)","bottlenecks":[],"constraint_compatibility":"Fits easily","trade_offs":"Space vs time","optimization_opportunities":[]}',
        '{"related_problems":["Two Sum"],"weak_patterns":[],"revision_tasks":["Review sets"],"next_objectives":["Sliding Window"]}',
        # 5. ExplanationGenerator
        '{"algorithm_explanation":"Track seen elements","step_by_step":["Init set","Check membership"],"dry_run":"nums=[1,2,1] -> true","correctness_reasoning":"Set invariant","optimization_reasoning":"O(n^2) to O(n)","real_world_applications":["Deduplication pipelines"]}',
    ]
    call_idx = {"i": 0}

    async def fake_generate(*args, **kwargs):
        idx = call_idx["i"] % len(responses)
        call_idx["i"] += 1
        return LLMResponse(
            content=responses[idx],
            model="mock-model",
            provider="groq",
            input_tokens=110,
            output_tokens=90,
        )

    pm = MagicMock(spec=ProviderManager)
    primary_mock = MagicMock()
    primary_mock.name = "groq"
    primary_mock.model = "mock-model"
    pm.get_primary.return_value = primary_mock
    pm.generate_with_fallback = AsyncMock(side_effect=fake_generate)

    orch = OrchestrationService(pm)

    # First run: executes LLM calls and persists v2 payload
    res1 = asyncio.run(orch.analyze_problem(user_id=user_id, problem_id=problem_id, force_refresh=False))
    assert res1["cached"] is False
    assert res1["pattern_detection"]["primary_pattern"] == "Hash Set"
    assert len(res1["solutions"]) == 4  # 2 approaches x (Python + C++)
    assert res1["explanation"]["dry_run"] == "nums=[1,2,1] -> true"
    assert call_idx["i"] == 6

    # Verify AgentRun rows all completed (no stuck 'started' run2) and recorded tokens!
    db = SessionLocal()
    try:
        runs = db.query(AgentRun).filter(AgentRun.problem_id == problem_id).all()
        assert len(runs) == 6
        assert all(r.status == "completed" for r in runs)
        assert all(r.input_tokens == 110 and r.output_tokens == 90 for r in runs)
        pp_count = db.query(ProblemPattern).filter(ProblemPattern.problem_id == problem_id).count()
        assert pp_count == 2  # "Hash Set" deduplicated + "Sorting"
    finally:
        db.close()

    # Second run without force_refresh: instant cache hit, zero extra LLM calls!
    res2 = asyncio.run(orch.analyze_problem(user_id=user_id, problem_id=problem_id, force_refresh=False))
    assert res2["cached"] is True
    assert call_idx["i"] == 6  # No new LLM calls!

    # Third run WITH force_refresh=True: re-runs cleanly without ProblemPattern IntegrityError or duplicate solutions!
    res3 = asyncio.run(orch.analyze_problem(user_id=user_id, problem_id=problem_id, force_refresh=True))
    assert res3["cached"] is False
    assert len(res3["solutions"]) == 4
