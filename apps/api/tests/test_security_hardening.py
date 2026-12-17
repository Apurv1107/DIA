"""Security & Attack Prevention tests for DIA API V4.0.

Covers:
1. SSRF URL substring bypass prevention (platform_detector & /api/v1/ingest/url)
2. HTTP Security headers (X-Content-Type-Options, X-Frame-Options, Referrer-Policy)
3. Sliding-window rate limiter 429 enforcement & Retry-After header
4. Testing endpoint DoS bounds validation (422 on oversized count/max_len)
5. Sandbox execution payload cap (>64KB rejected cleanly)
6. OAuth JWT fragment delivery verification (#token= rather than ?token=)
"""

from contextlib import contextmanager

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.core.auth import create_access_token
from app.core.rate_limit import RateLimitMiddleware
from app.database.session import get_db
from app.ingestion.platform_detector import detect_platform, is_supported_platform

client = TestClient(app)


@contextmanager
def _override_db_none():
    def _fake_db():
        yield None

    prev = app.dependency_overrides.get(get_db)
    app.dependency_overrides[get_db] = _fake_db
    try:
        yield
    finally:
        if prev is None:
            app.dependency_overrides.pop(get_db, None)
        else:
            app.dependency_overrides[get_db] = prev


def _auth_headers() -> dict[str, str]:
    tok = create_access_token({"sub": "00000000-0000-0000-0000-000000000001", "email": "sec@example.com"})
    return {"Authorization": f"Bearer {tok}"}


@pytest.mark.parametrize(
    "malicious_url",
    [
        "http://169.254.169.254/latest/meta-data/?leetcode.com",
        "http://127.0.0.1:8001/health?codeforces.com",
        "https://evil.com/leetcode.com/problems/two-sum/",
        "https://leetcode.com.evil.org/problems/two-sum/",
        "https://user:pass@leetcode.com/problems/two-sum/",
        "http://leetcode.com:8080/problems/two-sum/",
        "ftp://leetcode.com/problems/two-sum/",
        "https://[::1]/problems/codechef.com",
    ],
)
def test_ssrf_url_bypasses_are_rejected(malicious_url: str):
    assert is_supported_platform(malicious_url) is False
    info = detect_platform(malicious_url)
    assert info.platform == "unknown"
    assert info.confidence == 0.0


@pytest.mark.parametrize(
    "valid_url,expected_platform,expected_id",
    [
        ("https://leetcode.com/problems/two-sum/description/", "leetcode", "two-sum"),
        ("https://www.codeforces.com/contest/2276/problem/F", "codeforces", "2276F"),
        ("https://codeforces.com/problemset/problem/1900/A", "codeforces", "1900A"),
        ("https://www.codechef.com/problems/FLOW001", "codechef", "FLOW001"),
        ("https://practice.geeksforgeeks.org/problems/subarray-with-given-sum-1587115621/1", "gfg", "subarray-with-given-sum-1587115621"),
    ],
)
def test_legitimate_platform_urls_still_resolve(valid_url: str, expected_platform: str, expected_id: str):
    assert is_supported_platform(valid_url) is True
    info = detect_platform(valid_url)
    assert info.platform == expected_platform
    assert info.problem_identifier == expected_id


def test_ingest_url_blocks_ssrf_with_400():
    RateLimitMiddleware.reset()
    with _override_db_none():
        res = client.post(
            "/api/v1/ingest/url",
            json={"problem_url": "http://169.254.169.254/latest/meta-data/?leetcode.com"},
            headers=_auth_headers(),
        )
    assert res.status_code == 400
    assert "Unsupported platform" in res.json()["detail"]


def test_security_headers_attached_to_responses():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.headers.get("X-Content-Type-Options") == "nosniff"
    assert res.headers.get("X-Frame-Options") == "DENY"
    assert res.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"


def test_rate_limiter_enforces_429_and_resets(monkeypatch):
    monkeypatch.delenv("DIA_DISABLE_RATE_LIMIT", raising=False)
    RateLimitMiddleware.reset()
    try:
        limit, _ = RateLimitMiddleware.GROUP_LIMITS["auth"]
        ip_header = {"X-Forwarded-For": "198.51.100.77"}
        for _ in range(limit):
            r = client.post(
                "/api/v1/auth/login",
                json={"email": "invalid_user@example.com", "password": "wrong"},
                headers=ip_header,
            )
            assert r.status_code in (401, 422, 500, 503)
        blocked = client.post(
            "/api/v1/auth/login",
            json={"email": "invalid_user@example.com", "password": "wrong"},
            headers=ip_header,
        )
        assert blocked.status_code == 429
        assert "Retry-After" in blocked.headers
    finally:
        RateLimitMiddleware.reset()


def test_testing_endpoints_reject_unbounded_dos_payloads():
    RateLimitMiddleware.reset()
    headers = _auth_headers()
    r1 = client.post("/api/v1/testing/randomized", json={"count": 50000}, headers=headers)
    assert r1.status_code == 422
    r2 = client.post("/api/v1/testing/boundary", json={"max_len": 100000}, headers=headers)
    assert r2.status_code == 422
    r3 = client.post("/api/v1/testing/differential", json={"num_cases": 9999}, headers=headers)
    assert r3.status_code == 422


def test_execute_endpoint_rejects_oversized_source_payload():
    RateLimitMiddleware.reset()
    headers = _auth_headers()
    huge_code = "print('x')\n" * 10000  # > 65536 chars
    with _override_db_none():
        res = client.post(
            "/api/v1/execute",
            json={"source_code": huge_code, "language": "python", "memory": "16g", "cpus": "16"},
            headers=headers,
        )
    assert res.status_code in (400, 422)


def test_oauth_callback_uses_url_fragment():
    import inspect
    from app.api import oauth_routes

    src = inspect.getsource(oauth_routes.oauth_provider_callback)
    token_branch = src.split("jwt_token = create_access_token")[-1]
    assert "/oauth/callback#{q}" in token_branch
    assert "/oauth/callback?{q}" not in token_branch


def test_randomized_testing_blocks_oom_count_range():
    RateLimitMiddleware.reset()
    headers = _auth_headers()
    r_big = client.post(
        "/api/v1/testing/randomized",
        json={"count": 10, "count_range": [1000000, 1000000]},
        headers=headers,
    )
    assert r_big.status_code == 422

    r_mul = client.post(
        "/api/v1/testing/randomized",
        json={"count": 200, "count_range": [1, 500]},
        headers=headers,
    )
    assert r_mul.status_code == 422


def test_rate_limiter_ignores_leftmost_xff_spoof_and_wraps_cors(monkeypatch):
    monkeypatch.delenv("DIA_DISABLE_RATE_LIMIT", raising=False)
    RateLimitMiddleware.reset()
    try:
        limit, _ = RateLimitMiddleware.GROUP_LIMITS["auth"]
        # Spoofing changing leftmost IP while proxy-appended rightmost IP matches must still hit 429
        for i in range(limit):
            r = client.post(
                "/api/v1/auth/login",
                json={"email": "spoof@example.com", "password": "wrong"},
                headers={
                    "Origin": "http://localhost:3001",
                    "X-Forwarded-For": f"203.0.113.{i}, 198.51.100.88",
                },
            )
            assert r.status_code in (401, 422, 500, 503)

        # OPTIONS preflight skips rate-limiting cleanly
        opt = client.options(
            "/api/v1/auth/login",
            headers={
                "Origin": "http://localhost:3001",
                "Access-Control-Request-Method": "POST",
                "X-Forwarded-For": "203.0.113.99, 198.51.100.88",
            },
        )
        assert opt.status_code == 200

        blocked = client.post(
            "/api/v1/auth/login",
            json={"email": "spoof@example.com", "password": "wrong"},
            headers={
                "Origin": "http://localhost:3001",
                "X-Forwarded-For": "203.0.113.250, 198.51.100.88",
            },
        )
        assert blocked.status_code == 429
        # CORSMiddleware must be outermost so 429 carries ACAO header
        assert blocked.headers.get("access-control-allow-origin") == "http://localhost:3001"
    finally:
        RateLimitMiddleware.reset()


def test_auth_logout_revokes_jwt_jti():
    from app.core.auth import verify_token

    tok = create_access_token({"sub": "00000000-0000-0000-0000-000000000002", "email": "rev@example.com"})
    assert verify_token(tok) is not None

    RateLimitMiddleware.reset()
    res = client.post("/api/v1/auth/logout", headers={"Authorization": f"Bearer {tok}"})
    assert res.status_code == 200
    assert verify_token(tok) is None


def test_register_rejects_short_password_under_8_chars():
    RateLimitMiddleware.reset()
    with _override_db_none():
        res = client.post(
            "/api/v1/auth/register",
            json={"email": "shortpw@example.com", "password": "1234567"},
        )
    assert res.status_code == 422


def test_cross_tenant_idor_analysis_and_solution_bind_path_id():
    import inspect
    from app.api import routes

    src_ana = inspect.getsource(routes.create_analysis)
    src_sol = inspect.getsource(routes.create_solution)
    src_list = inspect.getsource(routes.list_analyses)
    assert 'payload["problem_id"] = problem_id' in src_ana
    assert 'payload["problem_id"] = problem_id' in src_sol
    assert "ProblemAnalysis.user_id == current_user" in src_list


def test_sm2_adaptive_scheduler_progression():
    from datetime import datetime, timezone
    from app.api.routes import compute_sm2_schedule

    now = datetime(2026, 12, 1, tzinfo=timezone.utc)
    _, s1 = compute_sm2_schedule("solved_independently", 5, None, now)
    assert s1["interval_days"] == 1 and s1["repetitions"] == 1
    _, s2 = compute_sm2_schedule("solved_independently", 5, s1, now)
    assert s2["interval_days"] == 6 and s2["repetitions"] == 2
    _, s3 = compute_sm2_schedule("solved_independently", 5, s2, now)
    assert s3["interval_days"] >= 14 and s3["repetitions"] == 3
    _, reset = compute_sm2_schedule("needs_revision", 2, s3, now)
    assert reset["interval_days"] == 1 and reset["repetitions"] == 0


def test_request_id_header_generated_and_propagated():
    RateLimitMiddleware.reset()
    r_gen = client.get("/health")
    assert r_gen.status_code == 200
    gen_id = r_gen.headers.get("X-Request-ID")
    assert gen_id and len(gen_id) >= 8

    r_echo = client.get("/health", headers={"X-Request-ID": "req-audit-123"})
    assert r_echo.status_code == 200
    assert r_echo.headers.get("X-Request-ID") == "req-audit-123"

    r_unsafe = client.get("/health", headers={"X-Request-ID": "bad id<script>"})
    assert r_unsafe.status_code == 200
    safe_id = r_unsafe.headers.get("X-Request-ID")
    assert safe_id and safe_id != "bad id<script>" and len(safe_id) == 16


def test_oauth_callback_errors_route_to_oauth_callback_page():
    RateLimitMiddleware.reset()
    with _override_db_none():
        res = client.get("/api/v1/oauth/google/callback?error=access_denied", follow_redirects=False)
    assert res.status_code in (302, 307)
    loc = res.headers.get("location", "")
    assert "/oauth/callback?" in loc
    assert "oauth_error=access_denied" in loc
    assert "/platforms?" not in loc


def test_oauth_callback_preserves_connect_mode_and_user_not_found_routing():
    from unittest.mock import AsyncMock, MagicMock, patch

    RateLimitMiddleware.reset()
    connect_state = create_access_token(
        {
            "purpose": "oauth_state",
            "provider": "google",
            "mode": "connect",
            "uid": "00000000-0000-0000-0000-000000000099",
        }
    )

    with _override_db_none():
        res_err = client.get(
            f"/api/v1/oauth/google/callback?error=access_denied&state={connect_state}",
            follow_redirects=False,
        )
    assert res_err.status_code in (302, 307)
    loc_err = res_err.headers.get("location", "")
    assert "/oauth/callback?" in loc_err
    assert "mode=connect" in loc_err

    fake_db = MagicMock()
    fake_db.query.return_value.filter.return_value.first.return_value = None

    def _missing_user_db():
        yield fake_db

    prev = app.dependency_overrides.get(get_db)
    app.dependency_overrides[get_db] = _missing_user_db
    try:
        with patch(
            "app.api.oauth_routes._exchange_oauth_identity",
            new=AsyncMock(return_value={"handle": "guser", "email": "g@example.com", "full_name": "G User"}),
        ):
            res_missing = client.get(
                f"/api/v1/oauth/google/callback?code=ok&state={connect_state}",
                follow_redirects=False,
            )
    finally:
        if prev is None:
            app.dependency_overrides.pop(get_db, None)
        else:
            app.dependency_overrides[get_db] = prev

    assert res_missing.status_code in (302, 307)
    loc_missing = res_missing.headers.get("location", "")
    assert "/oauth/callback?" in loc_missing
    assert "oauth_error=User+not+found" in loc_missing
    assert "mode=connect" in loc_missing


def test_review_user_code_calls_generate_with_fallback():
    from unittest.mock import AsyncMock, MagicMock, patch
    from uuid import UUID
    from app.providers.base import LLMResponse

    RateLimitMiddleware.reset()
    prob_id = "00000000-0000-0000-0000-000000000011"
    fake_problem = MagicMock()
    fake_problem.id = UUID(prob_id)
    fake_problem.title = "Two Sum"

    fake_db = MagicMock()
    fake_db.query.return_value.filter.return_value.first.return_value = fake_problem

    def _mock_db():
        yield fake_db

    fake_pm = MagicMock(spec=["generate_with_fallback"])
    fake_pm.generate_with_fallback = AsyncMock(
        return_value=LLMResponse(
            content='{"estimated_complexity":"O(n)","tle_risk":"Low","warnings":["Check duplicates"],"optimization_tips":["Use dict"]}',
            model="mock-model",
            provider="groq",
        )
    )

    prev = app.dependency_overrides.get(get_db)
    app.dependency_overrides[get_db] = _mock_db
    try:
        with patch("app.api.routes._provider_manager", fake_pm):
            res = client.post(
                f"/api/v1/problems/{prob_id}/review-code",
                json={"language": "python", "source_code": "def solve(a):\n    return len(a)\n"},
                headers=_auth_headers(),
            )
    finally:
        if prev is None:
            app.dependency_overrides.pop(get_db, None)
        else:
            app.dependency_overrides[get_db] = prev

    assert res.status_code == 200, res.text
    body = res.json()
    assert body["review_mode"] == "ai-agent (groq)"
    assert body["warnings"] == ["Check duplicates"]
    fake_pm.generate_with_fallback.assert_awaited_once()


def test_starter_problem_seed_matches_v2_schema_and_solutions():
    from uuid import uuid4
    from app.api.auth_routes import _seed_starter_problem_for_user
    from app.models import Problem, ProblemAnalysis, Solution

    added = []

    class FakeDb:
        def add(self, obj):
            added.append(obj)

        def flush(self):
            for obj in added:
                if isinstance(obj, Problem) and not getattr(obj, "id", None):
                    obj.id = uuid4()

    _seed_starter_problem_for_user(FakeDb(), uuid4())
    analyses = [o for o in added if isinstance(o, ProblemAnalysis)]
    solutions = [o for o in added if isinstance(o, Solution)]
    assert len(analyses) == 1
    payload = analyses[0].analysis
    assert payload["pattern_detection"]["primary_pattern"] == "Two Pointers"
    assert payload["problem_analysis"]["objective"]
    assert {a["approach_type"] for a in payload["approaches"]} == {"brute_force", "optimized", "optimal"}
    assert payload["visual_trace"]["visualizer_type"] == "array"
    assert len(payload["visual_trace"]["steps"]) >= 2
    assert {s.approach_type for s in solutions} == {"brute_force", "optimized", "optimal"}
    assert {s.language for s in solutions} == {"python", "cpp", "rust"}


def test_profile_allow_cloud_compiler_defaults_false():
    from app.api.auth_routes import UserResponse
    from app.models.profile import Profile

    col = Profile.__table__.columns["allow_cloud_compiler"]
    assert col.default.arg is False
    assert UserResponse.model_fields["allow_cloud_compiler"].default is False


def test_bug_report_accepts_jpg_png_svg_pdf_and_dispatches_email():
    from unittest.mock import AsyncMock, patch

    RateLimitMiddleware.reset()
    mock_send = AsyncMock(return_value=(True, "resend"))
    with patch("app.api.feedback_routes._send_bug_report_email", new=mock_send):
        r1 = client.post(
            "/api/v1/feedback/bug-report",
            data={
                "title": "Visualizer cutoff on mobile viewport",
                "category": "visualizers",
                "severity": "high",
                "steps_to_reproduce": "1. Open /visualizers\n2. Switch to DP Grid\n3. Observe scroll",
                "expected_behavior": "Clean horizontal scroll inside table",
                "actual_behavior": "Cell padding wraps",
                "page_url": "https://dia-three-gray.vercel.app/visualizers",
                "reporter_name": "Apurv",
                "reporter_email": "tester@example.com",
            },
            files=[
                ("attachments", ("screen 1.jpg", b"\xff\xd8\xff\xe0JPEGDATA", "image/jpeg")),
                ("attachments", ("screen2.png", b"\x89PNG\r\n\x1a\nPNGDATA", "image/png")),
                ("attachments", ("trace.pdf", b"%PDF-1.4\n%EOF", "application/pdf")),
            ],
        )
        assert r1.status_code == 201, r1.text
        d1 = r1.json()
        assert d1["report_id"].startswith("BUG-")
        assert d1["email_delivered"] is True
        assert d1["delivery_channel"] == "resend"
        assert d1["attachment_count"] == 3
        dispatched = mock_send.await_args_list[-1].args[0]
        assert [a["filename"] for a in dispatched["attachments"]] == [
            "screen_1.jpg",
            "screen2.png",
            "trace.pdf",
        ]

        r_svg = client.post(
            "/api/v1/feedback/bug-report",
            data={
                "title": "SVG diagram test report",
                "steps_to_reproduce": "1. Attach clean SVG diagram screenshot\n2. Submit",
            },
            files=[
                ("attachments", ("diagram.svg", b'<svg xmlns="http://www.w3.org/2000/svg"><circle r="5"/></svg>', "image/svg+xml")),
            ],
        )
        assert r_svg.status_code == 201, r_svg.text
        assert r_svg.json()["attachment_count"] == 1
    RateLimitMiddleware.reset()


def test_bug_report_rejects_malicious_svg_and_disallowed_extensions():
    RateLimitMiddleware.reset()
    base_data = {
        "title": "Security upload test",
        "steps_to_reproduce": "1. Try uploading unsafe or spoofed file attachment",
    }

    r_exe = client.post(
        "/api/v1/feedback/bug-report",
        data=base_data,
        files=[("attachments", ("payload.exe", b"MZ\x90\x00", "application/octet-stream"))],
    )
    assert r_exe.status_code == 400

    r_spoof_png = client.post(
        "/api/v1/feedback/bug-report",
        data=base_data,
        files=[("attachments", ("fake.png", b"NOT_A_PNG_HEADER", "image/png"))],
    )
    assert r_spoof_png.status_code == 400

    r_xss_svg = client.post(
        "/api/v1/feedback/bug-report",
        data=base_data,
        files=[("attachments", ("xss.svg", b"<svg><script>alert(1)</script></svg>", "image/svg+xml"))],
    )
    assert r_xss_svg.status_code == 400

    r_too_many = client.post(
        "/api/v1/feedback/bug-report",
        data=base_data,
        files=[
            ("attachments", ("a.png", b"\x89PNG\r\n\x1a\n1", "image/png")),
            ("attachments", ("b.png", b"\x89PNG\r\n\x1a\n2", "image/png")),
            ("attachments", ("c.png", b"\x89PNG\r\n\x1a\n3", "image/png")),
            ("attachments", ("d.png", b"\x89PNG\r\n\x1a\n4", "image/png")),
        ],
    )
    assert r_too_many.status_code == 400
    RateLimitMiddleware.reset()


def test_jwt_secret_validation_rejects_weak_and_empty():
    from app.core.config import validate_jwt_secret

    for bad in ("", "   ", "too-short-secret", "dia-secret-key-change-in-production", "password"):
        with pytest.raises(RuntimeError):
            validate_jwt_secret(bad)

    strong = "a" * 32
    assert validate_jwt_secret(strong) == strong


def test_ssrf_strict_https_and_ingestion_redirect_handle_guards():
    import asyncio
    import inspect
    from app.ingestion import codechef, gfg, leetcode, codeforces

    # Plaintext HTTP is now rejected even on allowlisted hosts
    assert is_supported_platform("http://leetcode.com/problems/two-sum/") is False
    assert is_supported_platform("https://leetcode.com:80/problems/two-sum/") is False

    # URL helpers delegate to detect_platform and block substring bypasses
    assert gfg.is_gfg_url("https://evil.com/geeksforgeeks.org/problems/two-sum/1") is False
    assert codechef.is_codechef_url("https://evil.com/codechef.com/problems/FLOW001") is False
    assert leetcode.is_leetcode_url("https://evil.com/leetcode.com/problems/two-sum/") is False
    assert codeforces.is_codeforces_url("https://evil.com/codeforces.com/problemset/problem/4/A") is False

    # follow_redirects=False enforced across ingestion clients
    for mod in (codechef, gfg, leetcode, codeforces):
        src = inspect.getsource(mod)
        assert "follow_redirects=False" in src
        assert "follow_redirects=True" not in src

    # Malicious handles with traversal/query characters are rejected without HTTP calls
    async def _check_handles():
        for bad_handle in ("../admin", "user@evil.com", "foo?x=1", "bar#frag", ""):
            assert await codechef.fetch_user_profile(bad_handle) is None
            assert await gfg.fetch_user_profile(bad_handle) is None
            assert await leetcode.fetch_user_profile(bad_handle) is None
            assert await codeforces.fetch_user_profile(bad_handle) is None

    asyncio.run(_check_handles())


def test_idor_schemas_omit_problem_id_field():
    from app.schemas.analysis import ProblemAnalysisCreate
    from app.schemas.solution import SolutionCreate

    assert "problem_id" not in ProblemAnalysisCreate.model_fields
    assert "problem_id" not in SolutionCreate.model_fields


@pytest.mark.asyncio
async def test_gemini_uses_header_and_sanitizes_upstream_errors():
    from unittest.mock import AsyncMock, MagicMock, patch
    from app.providers.base import LLMError
    from app.providers.gemini import GeminiProvider

    prov = GeminiProvider(api_key="AIzaFakeTestSecretKeyValue12345", model="gemini-flash-lite-latest")

    mock_resp = MagicMock()
    mock_resp.status_code = 400
    mock_resp.text = "INTERNAL_UPSTREAM_SECRET_DETAIL_LEAK"

    mock_client = AsyncMock()
    mock_client.post.return_value = mock_resp
    mock_ctx = AsyncMock()
    mock_ctx.__aenter__.return_value = mock_client
    mock_ctx.__aexit__.return_value = None

    with patch("app.providers.gemini.httpx.AsyncClient", return_value=mock_ctx):
        with pytest.raises(LLMError) as exc_info:
            await prov.generate("hello")

    assert "INTERNAL_UPSTREAM_SECRET_DETAIL_LEAK" not in str(exc_info.value)
    assert "AIzaFakeTestSecretKeyValue12345" not in str(exc_info.value)
    call_kwargs = mock_client.post.call_args.kwargs
    assert "?key=" not in mock_client.post.call_args.args[0]
    assert call_kwargs["headers"]["x-goog-api-key"] == "AIzaFakeTestSecretKeyValue12345"


def test_sandbox_hardening_limits_truncation_and_error_sanitization():
    from unittest.mock import patch
    from app.execution import sandbox
    from app.execution.models import CodeExecutionRequest

    # Unused memory/cpus client overrides removed from request model
    assert "memory" not in CodeExecutionRequest.model_fields
    assert "cpus" not in CodeExecutionRequest.model_fields

    # >64KB stdout truncated cleanly
    oversized = "A" * (sandbox.MAX_OUTPUT_BYTES + 2048)
    truncated = sandbox._truncate_output(oversized)
    assert truncated.endswith("\n[output truncated]")
    assert len(truncated.encode("utf-8")) <= sandbox.MAX_OUTPUT_BYTES + 64

    # Oversized test_input (>64KB) rejected cleanly by /api/v1/execute
    RateLimitMiddleware.reset()
    with _override_db_none():
        res = client.post(
            "/api/v1/execute",
            json={"source_code": "print(1)", "language": "python", "test_input": "1" * 70000},
            headers=_auth_headers(),
        )
    assert res.status_code in (400, 422)

    # Docker CLI args enforce swap + fsize ulimit, and host exceptions never leak paths
    captured_cmds = []

    class FakeProc:
        returncode = 0
        stdout = "ok"
        stderr = ""

    def fake_run(cmd, **kwargs):
        if cmd[:2] == ["docker", "run"]:
            captured_cmds.append(cmd)
        return FakeProc()

    with patch("app.execution.sandbox._docker_available", return_value=True), patch(
        "app.execution.sandbox.subprocess.run", side_effect=fake_run
    ):
        ok_res = sandbox.execute_python("print(1)")
    assert ok_res.status == "success"
    assert captured_cmds
    assert "--memory-swap" in captured_cmds[0]
    assert f"fsize={sandbox.DEFAULT_FSIZE_LIMIT}" in captured_cmds[0]

    def fake_fail_run(cmd, **kwargs):
        if cmd[:2] == ["docker", "run"]:
            raise RuntimeError("/secret/host/docker.sock failure")
        return FakeProc()

    with patch("app.execution.sandbox._docker_available", return_value=True), patch(
        "app.execution.sandbox.subprocess.run", side_effect=fake_fail_run
    ):
        err_res = sandbox.execute_python("print(1)")
    assert err_res.status == "sandbox_error"
    assert "/secret/host/docker.sock" not in (err_res.error or "")

    # Testing min_val > max_val rejected with 422
    r_bad_boundary = client.post(
        "/api/v1/testing/boundary",
        json={"min_val": 100, "max_val": 10},
        headers=_auth_headers(),
    )
    assert r_bad_boundary.status_code == 422
    r_bad_diff = client.post(
        "/api/v1/testing/differential",
        json={"min_val": 100, "max_val": 10},
        headers=_auth_headers(),
    )
    assert r_bad_diff.status_code == 422


def test_slowapi_testing_route_enforces_429_with_cors(monkeypatch):
    monkeypatch.delenv("DIA_DISABLE_RATE_LIMIT", raising=False)
    RateLimitMiddleware.reset()
    try:
        limit, _ = RateLimitMiddleware.GROUP_LIMITS["testing"]
        headers = {**_auth_headers(), "Origin": "http://localhost:3001", "X-Forwarded-For": "198.51.100.99"}
        for _ in range(limit):
            r = client.post("/api/v1/testing/boundary", json={"min_val": 1, "max_val": 5, "max_len": 5}, headers=headers)
            assert r.status_code == 200
        blocked = client.post("/api/v1/testing/boundary", json={"min_val": 1, "max_val": 5, "max_len": 5}, headers=headers)
        assert blocked.status_code == 429
        assert "Retry-After" in blocked.headers
        assert blocked.headers.get("access-control-allow-origin") == "http://localhost:3001"
    finally:
        RateLimitMiddleware.reset()


def test_phase3_password_policy_full_logout_cors_and_problem_url():
    from app.core.auth import create_refresh_token, verify_token
    from app.core.config import Settings
    from app.schemas.problem import ProblemCreate, ProblemUpdate

    # Password complexity + common password denylist
    RateLimitMiddleware.reset()
    with _override_db_none():
        for weak_pw in ("password123", "onlylowercaseletters", "123456789012", "Abcdefgh"):
            r = client.post(
                "/api/v1/auth/register",
                json={"email": "weakpw@example.com", "password": weak_pw},
            )
            assert r.status_code == 422, f"Expected 422 for weak password: {weak_pw}"

    # Logout revokes both access token and refresh token
    access_tok = create_access_token({"sub": "00000000-0000-0000-0000-000000000003", "email": "both@example.com"})
    refresh_tok = create_refresh_token({"sub": "00000000-0000-0000-0000-000000000003", "email": "both@example.com"})
    assert verify_token(access_tok) is not None
    assert verify_token(refresh_tok) is not None

    res_out = client.post(
        "/api/v1/auth/logout",
        json={"refresh_token": refresh_tok},
        headers={"Authorization": f"Bearer {access_tok}"},
    )
    assert res_out.status_code == 200
    assert verify_token(access_tok) is None
    assert verify_token(refresh_tok) is None

    # Wildcard CORS origin stripped
    s = Settings(CORS_ORIGINS="*, https://dia-three-gray.vercel.app/, http://localhost:3001")
    assert "*" not in s.cors_origins_list
    assert s.cors_origins_list == ["https://dia-three-gray.vercel.app", "http://localhost:3001"]

    # Stored-XSS / unsafe problem_url rejected
    for unsafe_url in ("javascript:alert(1)", "data:text/html,<script>alert(1)</script>", "http://127.0.0.1/admin", "https://localhost:8001/x"):
        with pytest.raises(Exception):
            ProblemCreate(title="XSS Test", description="Desc", problem_url=unsafe_url)
        with pytest.raises(Exception):
            ProblemUpdate(problem_url=unsafe_url)

    valid_p = ProblemCreate(title="Two Sum", description="Find pair", problem_url="https://leetcode.com/problems/two-sum/")
    assert valid_p.problem_url == "https://leetcode.com/problems/two-sum/"


def test_no_legacy_supabase_or_permissive_rls_in_repo():
    from pathlib import Path
    from app.core.config import Settings

    assert all(not k.startswith("SUPABASE_") for k in Settings.model_fields)

    repo_root = Path(__file__).resolve().parents[3]
    assert not (repo_root / "supabase").exists()
    assert not (repo_root / "apps" / "web" / "src" / "lib" / "supabase.ts").exists()

    for search_dir in (repo_root / "apps" / "api" / "app", repo_root / "apps" / "web" / "src"):
        for p in search_dir.rglob("*"):
            if p.is_file() and "__pycache__" not in p.parts:
                assert "supabase" not in p.read_text(encoding="utf-8", errors="ignore").lower(), str(p)

    schema_sql = (repo_root / "apps" / "api" / "schema.sql").read_text(encoding="utf-8")
    assert "FOR ALL USING (true)" not in schema_sql
    for required in ("revoked_tokens", "bug_reports", "platform_connections", "portfolio_public", "canonical_analyses"):
        assert required in schema_sql


def test_byok_header_validation_and_import_local_ownership():
    from app.api.routes import _build_byok_provider
    from starlette.requests import Request as StarletteRequest

    def _make_req(headers: dict) -> StarletteRequest:
        raw_headers = [(k.lower().encode("latin-1"), v.encode("latin-1")) for k, v in headers.items()]
        return StarletteRequest({"type": "http", "headers": raw_headers})

    assert _build_byok_provider(_make_req({})) is None

    for bad_headers in (
        {"X-User-LLM-Provider": "evil-provider", "X-User-LLM-Key": "sk-valid-length-key-123"},
        {"X-User-LLM-Provider": "groq", "X-User-LLM-Key": "short"},
    ):
        with pytest.raises(Exception):
            _build_byok_provider(_make_req(bad_headers))

    p = _build_byok_provider(
        _make_req({"X-User-LLM-Provider": "cerebras", "X-User-LLM-Key": "csk-valid-length-12345"})
    )
    assert p is not None and p.name == "cerebras"

    # Ownership isolation on /analyses/import-local -> 404 when problem belongs to another user or is absent
    from unittest.mock import MagicMock
    from app.api.routes import get_orchestration

    mock_db = MagicMock()
    mock_db.query.return_value.filter.return_value.first.return_value = None

    def _fake_mock_db():
        yield mock_db

    RateLimitMiddleware.reset()
    tok = create_access_token({"sub": "00000000-0000-0000-0000-000000000009", "email": "localiso@example.com"})
    prev_db = app.dependency_overrides.get(get_db)
    prev_orch = app.dependency_overrides.get(get_orchestration)
    app.dependency_overrides[get_db] = _fake_mock_db
    app.dependency_overrides[get_orchestration] = lambda: MagicMock()
    try:
        res = client.post(
            "/api/v1/problems/00000000-0000-0000-0000-000000000001/analyses/import-local",
            headers={"Authorization": f"Bearer {tok}"},
            json={
                "provider_name": "local-ollama",
                "model_name": "qwen2.5-coder:7b",
                "stage1": {
                    "problem_analysis": {
                        "objective": "Obj",
                        "inputs": "In",
                        "outputs": "Out",
                        "constraints": [],
                        "edge_cases": [],
                        "observations": [],
                        "difficulty_assessment": "easy",
                    },
                    "pattern_detection": {
                        "primary_pattern": "Hash Map",
                        "secondary_patterns": [],
                        "candidate_algorithms": [],
                        "data_structures": [],
                        "confidence_score": 0.9,
                        "reasoning": "R",
                    },
                    "recommendations": {},
                },
                "stage2": {
                    "approaches": [],
                    "complexity": {
                        "time_complexity": "O(n)",
                        "space_complexity": "O(n)",
                        "bottlenecks": [],
                        "constraint_compatibility": "ok",
                        "trade_offs": "none",
                        "optimization_opportunities": [],
                    },
                    "explanation": {
                        "algorithm_explanation": "exp",
                        "step_by_step": [],
                        "dry_run": "dr",
                        "correctness_reasoning": "cr",
                        "optimization_reasoning": "or",
                        "real_world_applications": [],
                    },
                },
            },
        )
    finally:
        if prev_db is None:
            app.dependency_overrides.pop(get_db, None)
        else:
            app.dependency_overrides[get_db] = prev_db
        if prev_orch is None:
            app.dependency_overrides.pop(get_orchestration, None)
        else:
            app.dependency_overrides[get_orchestration] = prev_orch
    assert res.status_code == 404
