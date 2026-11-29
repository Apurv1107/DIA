"""Phase A (V3.0) comprehensive tests:
- 4-platform URL detection (LeetCode, CodeChef, Codeforces, GeeksforGeeks)
- Live API problem ingestion across all 4 platforms
- Live multi-platform catalog search
- Platform handle linking, bio-token ownership verification, and live Codeforces AC sync
"""

from uuid import uuid4
import httpx
import pytest
from unittest.mock import AsyncMock, patch
from fastapi.testclient import TestClient

from app.main import app
from app.database.session import SessionLocal, engine
from app.models import Profile
from app.ingestion.platform_detector import detect_platform, is_supported_platform

client = TestClient(app)
_CLEANUP_EMAILS = []


@pytest.fixture(scope="module", autouse=True)
def cleanup_phase_a_users():
    yield
    if SessionLocal is not None and _CLEANUP_EMAILS:
        db = SessionLocal()
        try:
            db.query(Profile).filter(Profile.email.in_(_CLEANUP_EMAILS)).delete(synchronize_session=False)
            db.commit()
        finally:
            db.close()


def _register_temp_user():
    email = f"phasea_{uuid4().hex[:8]}@example.com"
    _CLEANUP_EMAILS.append(email)
    resp = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "Password123!", "full_name": "Phase A Tester"},
    )
    assert resp.status_code == 201, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


# ---------------------------------------------------------------------------
# 1. URL Detection Across All 4 Platforms
# ---------------------------------------------------------------------------

def test_four_platform_url_detection():
    lc = detect_platform("https://leetcode.com/problems/two-sum/")
    assert lc.platform == "leetcode" and lc.problem_identifier == "two-sum"

    cc1 = detect_platform("https://www.codechef.com/problems/FLOW001")
    assert cc1.platform == "codechef" and cc1.problem_identifier == "FLOW001"

    cc2 = detect_platform("https://www.codechef.com/START120D/problems/SUBARR")
    assert cc2.platform == "codechef" and cc2.problem_identifier == "SUBARR"

    cf1 = detect_platform("https://codeforces.com/problemset/problem/4/A")
    assert cf1.platform == "codeforces" and cf1.problem_identifier == "4A"

    cf2 = detect_platform("https://codeforces.com/contest/1900/problem/B1")
    assert cf2.platform == "codeforces" and cf2.problem_identifier == "1900B1"

    gfg1 = detect_platform("https://www.geeksforgeeks.org/problems/subarray-with-given-sum-1587115621/1")
    assert gfg1.platform == "gfg" and gfg1.problem_identifier == "subarray-with-given-sum-1587115621"

    gfg2 = detect_platform("https://practice.geeksforgeeks.org/problems/kadanes-algorithm-1587115620/1")
    assert gfg2.platform == "gfg" and gfg2.problem_identifier == "kadanes-algorithm-1587115620"

    assert is_supported_platform("https://codeforces.com/problemset/problem/4/A") is True
    assert is_supported_platform("https://www.geeksforgeeks.org/problems/two-sum/1") is True


# ---------------------------------------------------------------------------
# 2. Live API Ingestion Across LeetCode, Codeforces, CodeChef, and GFG
# ---------------------------------------------------------------------------

@pytest.mark.skipif(engine is None, reason="DATABASE_URL not configured")
def test_live_four_platform_ingestion_and_catalog():
    headers = _register_temp_user()

    # 1. LeetCode
    r_lc = client.post(
        "/api/v1/ingest/url",
        json={"problem_url": "https://leetcode.com/problems/two-sum/"},
        headers=headers,
    )
    assert r_lc.status_code == 200, r_lc.text
    lc = r_lc.json()
    assert lc["platform"] == "leetcode" and lc["fetched"] is True
    assert lc["title"] == "Two Sum"

    # 2. Codeforces (4A - Watermelon)
    r_cf = client.post(
        "/api/v1/ingest/url",
        json={"problem_url": "https://codeforces.com/problemset/problem/4/A"},
        headers=headers,
    )
    assert r_cf.status_code == 200, r_cf.text
    cf = r_cf.json()
    assert cf["platform"] == "codeforces" and cf["fetched"] is True
    assert "Watermelon" in cf["title"]
    assert cf["difficulty"] == "easy"
    assert cf["rating"] == 800

    # 3. CodeChef (FLOW001 - Add Two Numbers)
    r_cc = client.post(
        "/api/v1/ingest/url",
        json={"problem_url": "https://www.codechef.com/problems/FLOW001"},
        headers=headers,
    )
    assert r_cc.status_code == 200, r_cc.text
    cc = r_cc.json()
    assert cc["platform"] == "codechef" and cc["fetched"] is True
    assert "Add Two Numbers" in cc["title"]
    assert len(cc["examples"]) >= 1

    # 4. GeeksforGeeks (Indexes of Subarray Sum)
    r_gfg = client.post(
        "/api/v1/ingest/url",
        json={"problem_url": "https://www.geeksforgeeks.org/problems/subarray-with-given-sum-1587115621/1"},
        headers=headers,
    )
    assert r_gfg.status_code == 200, r_gfg.text
    gfg = r_gfg.json()
    assert gfg["platform"] == "gfg" and gfg["fetched"] is True
    assert "Subarray Sum" in gfg["title"]
    assert len(gfg["company_tags"]) >= 1

    # 5. Unified Multi-Platform Catalog Search
    r_cat = client.get("/api/v1/ingest/catalog?platform=all&limit=12", headers=headers)
    assert r_cat.status_code == 200, r_cat.text
    cat = r_cat.json()
    platforms_returned = {item["platform"] for item in cat}
    assert len(cat) >= 6
    assert {"codeforces", "gfg", "codechef"}.issubset(platforms_returned)


# ---------------------------------------------------------------------------
# 3. Handle Linking, Bio Ownership Verification, and Official AC Sync
# ---------------------------------------------------------------------------

@pytest.mark.skipif(engine is None, reason="DATABASE_URL not configured")
def test_handle_linking_ownership_and_live_codeforces_ac_sync():
    headers = _register_temp_user()

    # Connect live Codeforces handle 'tourist'
    r_conn = client.post(
        "/api/v1/platforms/connections",
        json={"platform": "codeforces", "handle": "tourist"},
        headers=headers,
    )
    assert r_conn.status_code == 201, r_conn.text
    conn_data = r_conn.json()
    assert conn_data["platform"] == "codeforces"
    assert conn_data["handle"].lower() == "tourist"
    assert conn_data["is_verified"] is False
    token = conn_data["verification_token"]
    assert token.startswith("DIA-VERIFY-")
    assert conn_data["profile_metadata"].get("rating") is not None

    # Verify bio-token ownership check (mocking bio_text containing the exact token)
    with patch(
        "app.api.platform_routes.fetch_cf_profile",
        new=AsyncMock(return_value={"handle": "tourist", "rating": 3900, "rank": "legendary grandmaster", "bio_text": f"Gennady {token}"}),
    ):
        r_ver = client.post("/api/v1/platforms/connections/codeforces/verify", headers=headers)
        assert r_ver.status_code == 200, r_ver.text
        assert r_ver.json()["is_verified"] is True

    # Find a real problem that 'tourist' recently got Verdict OK on via Codeforces API
    cf_subs = httpx.get(
        "https://codeforces.com/api/user.status",
        params={"handle": "tourist", "from": 1, "count": 50},
        timeout=15,
    ).json()["result"]
    ok_sub = next(s for s in cf_subs if s.get("verdict") == "OK" and s.get("problem", {}).get("contestId"))
    cid = ok_sub["problem"]["contestId"]
    idx = ok_sub["problem"]["index"]
    pname = ok_sub["problem"]["name"]

    # Create that problem in DIA
    r_prob = client.post(
        "/api/v1/problems",
        json={
            "title": f"{cid}{idx} - {pname}",
            "platform": "codeforces",
            "problem_url": f"https://codeforces.com/contest/{cid}/problem/{idx}",
            "description": f"Codeforces {cid}{idx}",
            "difficulty": "hard",
        },
        headers=headers,
    )
    assert r_prob.status_code == 201, r_prob.text
    prob_id = r_prob.json()["id"]

    # Call official external AC verification -> must confirm AC live from Codeforces!
    r_ac = client.post(f"/api/v1/problems/{prob_id}/verify-external", headers=headers)
    assert r_ac.status_code == 200, r_ac.text
    ac_data = r_ac.json()
    assert ac_data["verified"] is True
    assert ac_data["proof"]["submission_id"] != ""

    # Confirm learning_record now has external_verified=True
    r_lr = client.get(f"/api/v1/problems/{prob_id}/learning-record", headers=headers)
    assert r_lr.status_code == 200
    assert r_lr.json()["external_verified"] is True
