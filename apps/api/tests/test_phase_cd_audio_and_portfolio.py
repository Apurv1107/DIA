"""Phase C & Phase D (V3.0) comprehensive tests:
- Phase C: DIA Pulse 2-Speaker Neural TTS Audio Explainer + VisualTrace step synchronization & caching
- Phase D: Public Recruiter-Ready Verified DSA Portfolio (unauthenticated access + privacy guardrails)
"""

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
def cleanup_phase_cd_users():
    yield
    if SessionLocal is not None and _CLEANUP_EMAILS:
        db = SessionLocal()
        try:
            db.query(Profile).filter(Profile.email.in_(_CLEANUP_EMAILS)).delete(synchronize_session=False)
            db.commit()
        finally:
            db.close()


@pytest.mark.skipif(engine is None, reason="DATABASE_URL not configured")
def test_dia_pulse_audio_explainer_live_and_cached():
    email = f"phasec_{uuid4().hex[:8]}@example.com"
    _CLEANUP_EMAILS.append(email)
    reg = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "Password123!", "full_name": "Phase C Audio Tester"},
    )
    assert reg.status_code == 201, reg.text
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    prob = client.post(
        "/api/v1/problems",
        json={
            "title": "Two Sum II - Input Array Is Sorted",
            "platform": "leetcode",
            "description": (
                "Given a 1-indexed array of integers numbers that is already sorted in non-decreasing order, "
                "find two numbers such that they add up to a specific target number using two pointers."
            ),
            "difficulty": "medium",
        },
        headers=headers,
    ).json()
    prob_id = prob["id"]

    # 1. Generate live 2-speaker neural TTS audio + auto-synced visual trace
    r1 = client.post(f"/api/v1/problems/{prob_id}/audio-explainer", json={}, headers=headers)
    assert r1.status_code == 200, r1.text
    data = r1.json()
    assert data["cached"] is False
    assert data["headline"]
    assert data["key_takeaway"]
    assert len(data["turns"]) >= 4

    speakers = {t["speaker"] for t in data["turns"]}
    assert "Alex" in speakers and "Maya" in speakers

    # Verify visual_trace was auto-generated and all step_index pointers are in range
    vt = data.get("visual_trace")
    assert vt is not None
    step_count = len(vt["steps"])
    assert step_count >= 2
    for turn in data["turns"]:
        assert 0 <= turn["step_index"] < step_count

    # Verify edge-tts neural MP3 synthesis succeeded
    assert data["tts_engine"] == "edge-tts-neural"
    mp3_urls = [t.get("audio_url") for t in data["turns"] if t.get("audio_url")]
    assert len(mp3_urls) == len(data["turns"])
    assert all(u.startswith("data:audio/mpeg;base64,") and len(u) > 500 for u in mp3_urls)

    # Verify dialogue NEVER cuts off on an unanswered question
    from app.agents.audio_explainer import is_dialogue_resolved

    assert is_dialogue_resolved(data["turns"]) is True
    assert not data["turns"][-1]["text"].strip().endswith("?")

    # 2. Second request hits DB cache instantaneously
    r2 = client.post(f"/api/v1/problems/{prob_id}/audio-explainer", json={}, headers=headers)
    assert r2.status_code == 200, r2.text
    assert r2.json()["cached"] is True


def test_ensure_complete_closing_turn_prevents_midway_candidate_question_cutoff():
    from app.agents.audio_explainer import ensure_complete_closing_turn, is_dialogue_resolved

    cutoff_turns = [
        {"speaker": "Alex", "text": "How do we color this permutation?", "step_index": 0},
        {"speaker": "Maya", "text": "We assign each element based on threshold K.", "step_index": 2},
        {
            "speaker": "Alex",
            "text": "Got it. But once everything is colored, how do we quickly make sure each color forms a nice, contiguous block without gaps?",
            "step_index": 6,
        },
    ]
    assert is_dialogue_resolved(cutoff_turns) is False

    repaired = ensure_complete_closing_turn(
        turns_dicts=list(cutoff_turns),
        key_takeaway="Use Disjoint Set Union to verify contiguous color segments in O(N) time",
        visual_steps=[
            {"step": 1, "title": "Init", "narration": "Start DSU."},
            {
                "step": 7,
                "title": "Check Validity with DSU",
                "narration": "Check if the set of positions for each color forms a single contiguous segment.",
            },
        ],
    )
    assert len(repaired) == 4
    assert repaired[-1]["speaker"] == "Maya"
    assert repaired[-1]["step_index"] == 1
    assert not repaired[-1]["text"].endswith("?")
    assert is_dialogue_resolved(repaired) is True


@pytest.mark.skipif(engine is None, reason="DATABASE_URL not configured")
def test_public_recruiter_portfolio_unauthenticated_and_privacy_safe():
    import httpx

    email = f"phased_{uuid4().hex[:8]}@example.com"
    _CLEANUP_EMAILS.append(email)
    reg = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "Password123!", "full_name": "Ada Lovelace"},
    )
    assert reg.status_code == 201, reg.text
    user_id = reg.json()["user_id"]
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    # Connect Codeforces @tourist
    conn = client.post(
        "/api/v1/platforms/connections",
        json={"platform": "codeforces", "handle": "tourist"},
        headers=headers,
    )
    assert conn.status_code in (200, 201), conn.text

    # Pick a real problem recently solved by @tourist on Codeforces so Official AC verification passes live
    cf_subs = httpx.get(
        "https://codeforces.com/api/user.status",
        params={"handle": "tourist", "from": 1, "count": 50},
        timeout=15,
    ).json()["result"]
    ok_sub = next(
        s for s in cf_subs if s.get("verdict") == "OK" and s.get("problem", {}).get("contestId")
    )
    cid = ok_sub["problem"]["contestId"]
    idx = ok_sub["problem"]["index"]
    pname = ok_sub["problem"]["name"]

    prob_resp = client.post(
        "/api/v1/problems",
        json={
            "title": f"{cid}{idx} - {pname}",
            "platform": "codeforces",
            "problem_url": f"https://codeforces.com/contest/{cid}/problem/{idx}",
            "description": f"Codeforces {cid}{idx} - {pname}",
            "difficulty": "hard",
        },
        headers=headers,
    )
    assert prob_resp.status_code == 201, prob_resp.text
    prob_id = prob_resp.json()["id"]

    ver = client.post(f"/api/v1/problems/{prob_id}/verify-external", json={}, headers=headers)
    assert ver.status_code == 200, ver.text
    assert ver.json()["verified"] is True

    # Attach a private note that MUST NEVER leak on the public portfolio
    secret_note = "PRIVATE_CANDIDATE_DIARY_NOTE_DO_NOT_EXPOSE_9912"
    rec_upd = client.post(
        "/api/v1/learning-records",
        json={
            "problem_id": prob_id,
            "status": "solved_independently",
            "independent_attempt": True,
            "hint_count": 0,
            "confidence_rating": 5,
            "user_notes": secret_note,
        },
        headers=headers,
    )
    assert rec_upd.status_code in (200, 201), rec_upd.text

    # Fetch public portfolio WITHOUT any Authorization header (simulating a recruiter)
    pub = client.get(f"/api/v1/public/portfolio/{user_id}")
    assert pub.status_code == 200, pub.text
    body = pub.json()

    assert body["user_id"] == user_id
    assert body["display_name"] == "Ada Lovelace"
    assert body["summary"]["total_problems"] >= 1
    assert body["summary"]["solved_independently"] >= 1
    assert body["summary"]["externally_verified_ac"] >= 1
    assert body["summary"]["connected_platforms_count"] == 1

    assert len(body["platforms"]) == 1
    assert body["platforms"][0]["platform"] == "codeforces"
    assert body["platforms"][0]["handle"] == "tourist"
    assert body["platforms"][0]["profile_metadata"].get("rating") is not None

    assert len(body["verified_solves"]) >= 1
    assert body["verified_solves"][0]["external_verified"] is True

    # Strict privacy checks: no private notes, no email, no password hashes
    raw_text = pub.text
    assert secret_note not in raw_text
    assert email not in raw_text
    assert "password_hash" not in raw_text

    # Non-existent user returns 404
    missing = client.get(f"/api/v1/public/portfolio/{uuid4()}")
    assert missing.status_code == 404
