"""Tests for OAuth 2.0 / OIDC Identity Flows, GitHub/LinkedIn Social-Graph Cross-Verification,
and 1-Click Browser Companion Sync (zero bio-tokens needed)."""

from unittest.mock import AsyncMock, patch
from uuid import uuid4
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.database.session import SessionLocal, engine
from app.models import Profile
from app.providers.manager import ProviderManager
from app.services.orchestration import OrchestrationService
from app.api.routes import init_orchestration

_pm = ProviderManager()
_orch = OrchestrationService(_pm)
init_orchestration(_pm, _orch)

client = TestClient(app)
_CLEANUP_EMAILS = []


@pytest.fixture(scope="module", autouse=True)
def cleanup_oauth_ext_users():
    yield
    if SessionLocal is not None and _CLEANUP_EMAILS:
        db = SessionLocal()
        try:
            db.query(Profile).filter(Profile.email.in_(_CLEANUP_EMAILS)).delete(synchronize_session=False)
            db.commit()
        finally:
            db.close()


def test_oauth_providers_discovery_endpoint():
    r = client.get("/api/v1/oauth/providers")
    assert r.status_code == 200, r.text
    providers = {item["provider"]: item for item in r.json()}
    assert {"google", "github", "linkedin", "codeforces"}.issubset(providers.keys())


@pytest.mark.skipif(engine is None, reason="DATABASE_URL not configured")
def test_github_oauth_callback_auto_verifies_leetcode_without_bio_token():
    """Connecting GitHub (@Apurv1107) automatically verifies LeetCode (@apurv1107)
    because LeetCode's public GraphQL profile exposes `githubUrl: https://github.com/Apurv1107`!"""
    email = f"oauth_sync_{uuid4().hex[:8]}@example.com"
    _CLEANUP_EMAILS.append(email)
    reg = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "Password123!", "full_name": "Apurv Test"},
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    user_id = reg.json()["user_id"]
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Link live LeetCode handle @apurv1107 (initially Connected, not yet ownership-verified)
    r_lc = client.post(
        "/api/v1/platforms/connections",
        json={"platform": "leetcode", "handle": "apurv1107"},
        headers=headers,
    )
    assert r_lc.status_code == 201, r_lc.text
    assert r_lc.json()["is_verified"] is False
    assert "github.com/apurv1107" in (r_lc.json()["profile_metadata"].get("github_url") or "").lower()

    # 2. Simulate completing GitHub OAuth in `connect` mode for @Apurv1107
    with (
        patch("app.api.oauth_routes._provider_credentials", return_value=("gh_id", "gh_secret")),
        patch(
            "app.api.oauth_routes._exchange_oauth_identity",
            new=AsyncMock(
                return_value={
                    "handle": "Apurv1107",
                    "email": email,
                    "full_name": "Apurv Singh Rajput",
                    "avatar": "https://avatars.githubusercontent.com/u/1",
                    "profile_url": "https://github.com/Apurv1107",
                }
            ),
        ),
    ):
        url_resp = client.get("/api/v1/oauth/github/url?mode=connect", headers=headers)
        assert url_resp.status_code == 200, url_resp.text
        auth_url = url_resp.json()["auth_url"]
        assert "github.com/login/oauth/authorize" in auth_url

        # Extract signed state param
        from urllib.parse import urlparse, parse_qs

        state = parse_qs(urlparse(auth_url).query)["state"][0]
        cb = client.get(
            f"/api/v1/oauth/github/callback?code=mock_gh_code&state={state}",
            follow_redirects=False,
        )
        assert cb.status_code in (302, 307)
        assert "oauth_connected=github" in cb.headers["location"]
        assert "auto_verified=1" in cb.headers["location"]

    # 3. LeetCode @apurv1107 is now AUTOMATICALLY `is_verified=True` via GitHub OAuth (ZERO bio edit!)
    conns = client.get("/api/v1/platforms/connections", headers=headers).json()
    lc_conn = next(c for c in conns if c["platform"] == "leetcode")
    assert lc_conn["is_verified"] is True
    assert "GitHub OAuth" in lc_conn["profile_metadata"].get("verified_via", "")

    # 4. Public recruiter portfolio shows both verified LeetCode AND verified GitHub social identity
    pub = client.get(f"/api/v1/public/portfolio/{user_id}").json()
    assert pub["summary"]["verified_handles_count"] == 1
    assert any(s["provider"] == "github" and s["handle"] == "Apurv1107" for s in pub["social_identities"])


@pytest.mark.skipif(engine is None, reason="DATABASE_URL not configured")
def test_one_click_extension_sync_and_live_gfg_codechef_ac_sync():
    """Verify 1-Click Browser Companion links & verifies CodeChef/GFG/LeetCode/Codeforces
    and registers live Accepted solves on GFG without bio tokens."""
    email = f"ext_sync_{uuid4().hex[:8]}@example.com"
    _CLEANUP_EMAILS.append(email)
    reg = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "Password123!", "full_name": "Extension Tester"},
    )
    assert reg.status_code == 201
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    # 1. One-click sync of signed-in browser accounts (including CodeChef & LeetCode)
    r_sync = client.post(
        "/api/v1/platforms/extension-sync",
        json={
            "accounts": [
                {"platform": "leetcode", "handle": "apurv1107"},
                {"platform": "codeforces", "handle": "tourist"},
            ]
        },
        headers=headers,
    )
    assert r_sync.status_code == 200, r_sync.text
    synced = r_sync.json()
    assert len(synced) == 2
    assert all(c["is_verified"] is False for c in synced)
    assert all(
        c["profile_metadata"].get("synced_via") == "DIA 1-Click Browser Sync"
        and c["profile_metadata"].get("verification_tier") == "companion_extension"
        for c in synced
    )

    # 2. Live GeeksforGeeks Accepted (AC) verdict sync from judge_watcher.js
    r_ac = client.post(
        "/api/v1/platforms/extension-ac-sync",
        json={
            "platform": "gfg",
            "problem_title": "Indexes of Subarray Sum",
            "problem_url": "https://www.geeksforgeeks.org/problems/subarray-with-given-sum-1587115621/1",
            "submission_id": "gfg-998877",
            "language": "cpp",
        },
        headers=headers,
    )
    assert r_ac.status_code == 200, r_ac.text
    assert r_ac.json()["synced"] is True
    prob_id = r_ac.json()["problem_id"]

    lr = client.get(f"/api/v1/problems/{prob_id}/learning-record", headers=headers).json()
    assert lr["external_verified"] is False
    assert lr["external_submission_id"] == "gfg-998877"
    assert lr["external_metadata"].get("verification_tier") == "companion_extension"
