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
    from app.main import _ensure_canonical_analyses_table
    from app.models import CanonicalAnalysis, ProblemAnalysis, Solution

    _ensure_canonical_analyses_table()

    run_tag = uuid4().hex[:8]
    canonical_slug = f"contains-dup-{run_tag}"
    email1 = f"orch1_{run_tag}@example.com"
    email2 = f"orch2_{run_tag}@example.com"
    _CLEANUP_EMAILS.extend([email1, email2])

    reg1 = client.post("/api/v1/auth/register", json={"email": email1, "password": "Password123!"})
    reg2 = client.post("/api/v1/auth/register", json={"email": email2, "password": "Password123!"})
    assert reg1.status_code == 201 and reg2.status_code == 201
    user1_id = reg1.json()["user_id"]
    user2_id = reg2.json()["user_id"]
    headers1 = {"Authorization": f"Bearer {reg1.json()['access_token']}"}
    headers2 = {"Authorization": f"Bearer {reg2.json()['access_token']}"}

    prob_payload = {
        "title": "Contains Duplicate",
        "description": "Check duplicates in array",
        "difficulty": "easy",
        "platform": "leetcode",
        "platform_id": canonical_slug,
        "problem_url": f"https://leetcode.com/problems/{canonical_slug}/",
    }
    prob1_id = client.post("/api/v1/problems", json=prob_payload, headers=headers1).json()["id"]
    prob2_id = client.post("/api/v1/problems", json=prob_payload, headers=headers2).json()["id"]

    # Mock 2 consolidated LLM calls (Stage 1 Strategy + Stage 2 Synthesis)
    stage1_json = (
        '{"problem_analysis":{"objective":"Check duplicates","inputs":"nums","outputs":"bool",'
        '"constraints":["n<=10^5"],"edge_cases":["empty"],"observations":["Hash set gives O(1) lookup"],'
        '"difficulty_assessment":"easy"},'
        '"pattern_detection":{"primary_pattern":"Hash Set","secondary_patterns":["Hash Set","Sorting"],'
        '"candidate_algorithms":["Hash lookup"],"data_structures":["Set"],"confidence_score":0.92,'
        '"reasoning":"Fast membership check"},'
        '"recommendations":{"related_problems":["Two Sum"],"weak_patterns":[],'
        '"revision_tasks":["Review sets"],"next_objectives":["Sliding Window"]}}'
    )
    stage2_json = (
        '{"approaches":['
        '{"approach_type":"brute_force","description":"Nested loops","bottleneck":"O(n^2) pairs",'
        '"mental_leap":"Trade space for O(1) lookup","algorithm_steps":["Loop i","Loop j"],'
        '"python_code":"def f(a): return len(a)!=len(set(a))","cpp_code":"bool f(){return false;}","rust_code":"",'
        '"time_complexity":"O(n^2)","space_complexity":"O(1)","correctness_notes":"Checks all pairs","trade_offs":"Slow"},'
        '{"approach_type":"optimal","description":"Hash set","bottleneck":"Reading input array is Omega(n)",'
        '"mental_leap":"Single pass seen set","algorithm_steps":["Insert into set"],'
        '"python_code":"def f(a):\\n    seen = set()\\n    for x in a:\\n        if x in seen:\\n            return True\\n        seen.add(x)\\n    return False",'
        '"cpp_code":"bool f(const vector<int>& a) {\\n    unordered_set<int> s;\\n    for (int x : a) {\\n        if (s.count(x)) return true;\\n        s.insert(x);\\n    }\\n    return false;\\n}","rust_code":"",'
        '"time_complexity":"O(n)","space_complexity":"O(n)","correctness_notes":"Exact","trade_offs":"Uses O(n) memory"}],'
        '"complexity":{"time_complexity":"O(n)","space_complexity":"O(n)","bottlenecks":[],'
        '"constraint_compatibility":"Fits easily","trade_offs":"Space vs time","optimization_opportunities":[]},'
        '"explanation":{"algorithm_explanation":"Track seen elements","step_by_step":["Init set","Check membership"],'
        '"dry_run":"nums=[1,2,1] -> true","correctness_reasoning":"Set invariant",'
        '"optimization_reasoning":"O(n^2) to O(n)","real_world_applications":["Deduplication pipelines"]}}'
    )
    responses = [stage1_json, stage2_json]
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

    try:
        # 1. User 1 first run: 2 LLM calls + user DB + global canonical cache populated
        res1 = asyncio.run(orch.analyze_problem(user_id=user1_id, problem_id=prob1_id, force_refresh=False))
        assert res1["cached"] is False
        assert res1["pattern_detection"]["primary_pattern"] == "Hash Set"
        assert len(res1["solutions"]) == 4  # 2 approaches x (Python + C++)
        assert res1["explanation"]["dry_run"] == "nums=[1,2,1] -> true"
        assert call_idx["i"] == 2

        db = SessionLocal()
        try:
            runs = db.query(AgentRun).filter(AgentRun.problem_id == prob1_id).all()
            assert len(runs) == 2
            assert {r.task_type for r in runs} == {"consolidated_strategy", "consolidated_synthesis"}
            assert all(r.status == "completed" for r in runs)
            assert all(r.input_tokens == 110 and r.output_tokens == 90 for r in runs)
            pp_count = db.query(ProblemPattern).filter(ProblemPattern.problem_id == prob1_id).count()
            assert pp_count == 2  # "Hash Set" deduplicated + "Sorting"
        finally:
            db.close()

        # 2. User 1 second run: user cache hit, 0 extra LLM calls
        res2 = asyncio.run(orch.analyze_problem(user_id=user1_id, problem_id=prob1_id, force_refresh=False))
        assert res2["cached"] is True
        assert res2.get("cache_scope") == "user"
        assert call_idx["i"] == 2

        # 3. User 2 on same canonical problem: global canonical cache hit, 0 extra LLM calls
        res_global = asyncio.run(orch.analyze_problem(user_id=user2_id, problem_id=prob2_id, force_refresh=False))
        assert res_global["cached"] is True
        assert res_global.get("cache_scope") == "global"
        assert res_global["pattern_detection"]["primary_pattern"] == "Hash Set"
        assert len(res_global["solutions"]) == 4
        assert call_idx["i"] == 2

        db = SessionLocal()
        try:
            assert db.query(ProblemAnalysis).filter(ProblemAnalysis.problem_id == prob2_id).count() >= 1
            assert db.query(Solution).filter(Solution.problem_id == prob2_id).count() == 4
        finally:
            db.close()

        # 4. User 1 force_refresh=True: re-runs 2 calls cleanly without pattern IntegrityError
        res3 = asyncio.run(orch.analyze_problem(user_id=user1_id, problem_id=prob1_id, force_refresh=True))
        assert res3["cached"] is False
        assert call_idx["i"] == 4
        assert len(res3["solutions"]) == 4
    finally:
        db = SessionLocal()
        try:
            db.query(CanonicalAnalysis).filter(CanonicalAnalysis.problem_identifier == canonical_slug).delete(synchronize_session=False)
            db.commit()
        finally:
            db.close()


# ---------------------------------------------------------------------------
# 6. ProviderManager Multi-Model Pool, 429 Cooldown, Tiers & BYOK Override
# ---------------------------------------------------------------------------

def test_provider_manager_429_cooldown_fast_tier_and_byok_override():
    from app.providers.base import LLMProvider, parse_retry_after
    from app.providers.manager import ProviderSlot, _infer_tier
    from app.providers.openai_compat import OpenAICompatibleProvider

    # Verify 'mini' token does NOT falsely match inside 'gemini-2.5-flash'
    assert _infer_tier("gemini-2.5-flash") == "heavy"
    assert _infer_tier("gemini-2.5-flash-lite") == "fast"
    assert _infer_tier("gemini-flash-lite-latest") == "fast"
    assert _infer_tier("gpt-4o-mini") == "fast"
    assert _infer_tier("llama-3.3-70b-versatile") == "heavy"
    assert _infer_tier("llama-3.1-8b-instant") == "fast"

    assert parse_retry_after({"retry-after": "17"}) == 17.0
    assert parse_retry_after({"retry-after": "0"}) is None
    assert parse_retry_after({"retry-after": "9999"}) == 600.0

    class StubProvider(LLMProvider):
        def __init__(self, name: str, model: str, fail_429: bool = False):
            self._name = name
            self._model = model
            self._fail_429 = fail_429
            self.calls = 0

        @property
        def name(self) -> str:
            return self._name

        @property
        def model(self) -> str:
            return self._model

        async def generate(self, prompt: str, schema=None, temperature: float = 0.3, max_tokens=None):
            self.calls += 1
            if self._fail_429:
                raise LLMError("Rate limit hit", provider=self._name, status_code=429, retry_after_seconds=30.0)
            return LLMResponse(content=f'{{"from":"{self._name}:{self._model}"}}', model=self._model, provider=self._name)

    p_heavy_bad = StubProvider("groq", "llama-3.3-70b-versatile", fail_429=True)
    p_heavy_ok = StubProvider("gemini", "gemini-2.5-flash", fail_429=False)
    p_fast = StubProvider("cerebras", "llama3.1-8b", fail_429=False)

    pm = object.__new__(ProviderManager)
    pm._providers = {"groq": p_heavy_bad, "gemini": p_heavy_ok, "cerebras": p_fast}
    pm._slots = [
        ProviderSlot(provider_name="groq", model="llama-3.3-70b-versatile", tier="heavy", client=p_heavy_bad),
        ProviderSlot(provider_name="gemini", model="gemini-2.5-flash", tier="heavy", client=p_heavy_ok),
        ProviderSlot(provider_name="cerebras", model="llama3.1-8b", tier="fast", client=p_fast),
    ]
    pm._cooldowns = {}
    import threading
    pm._lock = threading.Lock()

    # Heavy call: p_heavy_bad returns 429 -> fails over ONCE to p_heavy_ok without retrying p_heavy_bad
    res1 = asyncio.run(pm.generate_with_fallback("solve", max_retries=2, tier="heavy"))
    assert res1.provider == "gemini"
    assert p_heavy_bad.calls == 1

    # Status shows slot 0 in cooldown
    statuses = pm.get_status()
    assert statuses[0]["available"] is False and statuses[0]["cooldown_remaining_sec"] > 0
    assert statuses[1]["available"] is True

    # Subsequent heavy call skips cooled-down p_heavy_bad completely
    res2 = asyncio.run(pm.generate_with_fallback("solve again", tier="heavy"))
    assert res2.provider == "gemini"
    assert p_heavy_bad.calls == 1

    # Fast tier prefers fast slot first
    res_fast = asyncio.run(pm.generate_with_fallback("fast review", tier="fast"))
    assert res_fast.provider == "cerebras"
    assert p_fast.calls == 1

    # BYOK provider_override bypasses pool completely
    byok = StubProvider("mistral", "codestral-latest", fail_429=False)
    res_byok = asyncio.run(pm.generate_with_fallback("byok test", provider_override=byok))
    assert res_byok.provider == "mistral"
    assert byok.calls == 1

    # OpenAICompatibleProvider builds clean endpoint URL
    ocp = OpenAICompatibleProvider(
        api_key="k_test_123456",
        model="llama-3.3-70b",
        base_url="https://api.cerebras.ai/v1/",
        provider_name="cerebras",
    )
    assert ocp._endpoint == "https://api.cerebras.ai/v1/chat/completions"
    assert ocp.name == "cerebras"


def test_consolidated_stage2_rejects_placeholders_retries_and_cleans_latex():
    import json
    from app.agents.consolidated_pipeline import (
        ConsolidatedPipeline,
        clean_complexity_notation,
        find_placeholder_issues,
    )
    from app.agents.schemas import Stage1StrategyOutput, Stage2SynthesisOutput
    from app.services.context import OrchestrationContext

    assert clean_complexity_notation(r"O(n \log^2 n)") == "O(n log^2 n)"
    assert clean_complexity_notation(r"$O(V \cdot \alpha(N))$") == "O(V · α(N))"

    def _make_stage2_payload(opt_py: str) -> str:
        return json.dumps(
            {
                "approaches": [
                    {
                        "approach_type": "brute_force",
                        "description": "Try all pairs",
                        "bottleneck": "Quadratic time",
                        "mental_leap": "Compress states",
                        "algorithm_steps": ["Loop"],
                        "python_code": "def solve_brute(n):\n    return sum(range(n))",
                        "cpp_code": "int solve(int n){return n;}",
                        "rust_code": "fn solve(n:i32)->i32{n}",
                        "time_complexity": "O(n^2)",
                        "space_complexity": "O(1)",
                        "correctness_notes": "Exact",
                        "trade_offs": "Slow",
                    },
                    {
                        "approach_type": "optimized",
                        "description": "Prefix pass",
                        "bottleneck": "Misses online merges",
                        "mental_leap": "Offline divide and conquer",
                        "algorithm_steps": ["Build"],
                        "python_code": "def solve_optimized(n):\n    ans = 0\n    for i in range(n):\n        if i % 2 == 0:\n            ans += i\n    return ans",
                        "cpp_code": "int opt(int n){\n    int ans = 0;\n    for (int i = 0; i < n; ++i) {\n        if (i % 2 == 0) ans += i;\n    }\n    return ans;\n}",
                        "rust_code": "fn opt(n: i32) -> i32 {\n    let mut ans = 0;\n    for i in 0..n {\n        if i % 2 == 0 { ans += i; }\n    }\n    ans\n}",
                        "time_complexity": r"O(n \log n)",
                        "space_complexity": "O(n)",
                        "correctness_notes": "Exact",
                        "trade_offs": "Needs extra array",
                    },
                    {
                        "approach_type": "optimal",
                        "description": "CDQ + Rollback DSU",
                        "bottleneck": "Sorting queries takes O(n log^2 n)",
                        "mental_leap": "Offline range queries + DSU connectivity => segment tree divide and conquer",
                        "algorithm_steps": ["Split mid", "Rollback DSU"],
                        "python_code": opt_py,
                        "cpp_code": "#include <vector>\nusing namespace std;\nint best(int n) {\n    vector<int> p(n);\n    for (int i = 0; i < n; ++i) p[i] = i;\n    return (int)p.size();\n}",
                        "rust_code": "fn best(n: usize) -> usize {\n    let mut p: Vec<usize> = (0..n).collect();\n    for i in 0..n { p[i] = i; }\n    p.len()\n}",
                        "time_complexity": r"O(n \log^2 n)",
                        "space_complexity": "O(n)",
                        "correctness_notes": "Exact invariant",
                        "trade_offs": "Tightest known bound",
                    },
                ],
                "complexity": {
                    "time_complexity": r"O(n \log^2 n)",
                    "space_complexity": "O(n)",
                    "bottlenecks": [],
                    "constraint_compatibility": "Fits 2.0s",
                    "trade_offs": "Offline memory vs query time",
                    "optimization_opportunities": [],
                },
                "explanation": {
                    "algorithm_explanation": "Rollback DSU over time intervals.",
                    "step_by_step": ["Partition", "Union", "Rollback"],
                    "dry_run": "4 nodes merged across mid",
                    "correctness_reasoning": "Each edge spans O(log n) nodes",
                    "optimization_reasoning": "Avoids full copies",
                    "real_world_applications": ["Dynamic graphs"],
                },
            }
        )

    stub_py = "def solve_optimal(n, a):\n    # Placeholder for full CDQ + DSU implementation\n    return solve_optimized(n, a)"
    scaffold_py = "import sys\n\nclass OptimalMooclearReactor:\n    def __init__(self):\n        pass\n\ndef solve():\n    print(\"Optimal Solution Framework Ready\")\n\nif __name__ == '__main__':\n    solve()"
    real_py = (
        "def solve_optimal(n, a):\n"
        "    parent = list(range(n))\n"
        "    def find(x):\n"
        "        while parent[x] != x:\n"
        "            x = parent[x]\n"
        "        return x\n"
        "    ans = 0\n"
        "    for i in range(n):\n"
        "        if find(i) == i:\n"
        "            ans += 1\n"
        "    return ans"
    )
    repaired_approach_json = json.dumps(
        {
            "approach_type": "optimal",
            "description": "CDQ + Rollback DSU",
            "bottleneck": "Segment tree DSU takes O(n log^2 n)",
            "mental_leap": "Offline query lifetimes over segment tree => rollback DSU",
            "algorithm_steps": ["Build interval tree", "DFS with rollback DSU"],
            "python_code": real_py,
            "cpp_code": "#include <vector>\nusing namespace std;\nint best(int n) {\n    vector<int> p(n);\n    for (int i = 0; i < n; ++i) p[i] = i;\n    return (int)p.size();\n}",
            "rust_code": "fn best(n: usize) -> usize {\n    let mut p: Vec<usize> = (0..n).collect();\n    for i in 0..n { p[i] = i; }\n    p.len()\n}",
            "time_complexity": r"O(n \log^2 n)",
            "space_complexity": "O(n)",
            "correctness_notes": "Exact invariant",
            "trade_offs": "Tightest known bound",
        }
    )

    bad_stage2 = Stage2SynthesisOutput.model_validate_json(_make_stage2_payload(stub_py))
    assert any("optimal.python" in issue for issue in find_placeholder_issues(bad_stage2))

    scaffold_stage2 = Stage2SynthesisOutput.model_validate_json(_make_stage2_payload(scaffold_py))
    assert any("optimal.python" in issue for issue in find_placeholder_issues(scaffold_stage2))

    stage1 = Stage1StrategyOutput.model_validate(
        {
            "problem_analysis": {
                "objective": "Maintain connected components",
                "inputs": "n, edges",
                "outputs": "count",
                "constraints": ["n <= 2e5"],
                "edge_cases": ["n=1"],
                "observations": ["Rollback DSU"],
                "difficulty_assessment": "hard",
            },
            "pattern_detection": {
                "primary_pattern": "Divide and Conquer",
                "secondary_patterns": ["DSU"],
                "candidate_algorithms": ["Rollback DSU"],
                "data_structures": ["DSU"],
                "confidence_score": 0.9,
                "reasoning": "Offline edge intervals",
            },
            "recommendations": {},
        }
    )

    pm = MagicMock(spec=ProviderManager)
    pm.generate_with_fallback = AsyncMock(
        side_effect=[
            LLMResponse(content=_make_stage2_payload(scaffold_py), model="m1", provider="gemini", input_tokens=50, output_tokens=100),
            LLMResponse(content=repaired_approach_json, model="m1", provider="gemini", input_tokens=70, output_tokens=300),
        ]
    )
    pipeline = ConsolidatedPipeline(pm)
    ctx = OrchestrationContext()

    res = asyncio.run(
        pipeline.run_stage2_synthesis(
            problem_title="2205F",
            problem_description="Graph + DSU problem",
            stage1=stage1,
            context=ctx,
        )
    )
    assert pm.generate_with_fallback.await_count == 2
    assert pm.generate_with_fallback.call_args_list[0].kwargs["max_tokens"] == 8192
    assert pm.generate_with_fallback.call_args_list[1].kwargs["max_tokens"] == 4096
    assert find_placeholder_issues(res) == []
    assert res.complexity.time_complexity == "O(n log^2 n)"
    assert res.approaches[2].time_complexity == "O(n log^2 n)"
    assert "find(i)" in res.approaches[2].python_code
    assert ctx.usage_by_agent["consolidated_synthesis"]["output_tokens"] == 400
