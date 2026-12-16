"""Phase 1: Database integration tests against real Supabase PostgreSQL."""
import pytest
from uuid import UUID, uuid4
from fastapi.testclient import TestClient
from sqlalchemy import text
from app.main import app
from app.database.session import SessionLocal, engine
from app.models import Problem, Profile, ProblemAnalysis, Solution, LearningRecord  # noqa: F401
from app.core.config import settings

pytestmark = pytest.mark.skipif(
    engine is None,
    reason="DATABASE_URL not configured",
)

client = TestClient(app)
_CREATED_USER_IDS = []


def _create_profile(user_id: str) -> None:
    db = SessionLocal()
    try:
        existing = db.query(Profile).filter(Profile.id == user_id).first()
        if not existing:
            db.add(Profile(id=user_id, email=f"dbtest_{user_id}@example.com", password_hash="hashed_pw"))
            db.commit()
            _CREATED_USER_IDS.append(user_id)
    finally:
        db.close()


@pytest.fixture(scope="module", autouse=True)
def cleanup_test_profiles():
    yield
    if SessionLocal is not None and _CREATED_USER_IDS:
        db = SessionLocal()
        try:
            db.query(Profile).filter(Profile.id.in_(_CREATED_USER_IDS)).delete(synchronize_session=False)
            db.commit()
        finally:
            db.close()


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _make_token(user_id: str) -> str:
    """Create a JWT for tests using the same secret key as auth module."""
    from jose import jwt
    from app.core.auth import get_secret_key
    return jwt.encode({"sub": user_id}, get_secret_key(), algorithm="HS256")


def _auth_headers(user_id: str):
    _create_profile(user_id)
    return {"Authorization": f"Bearer {_make_token(user_id)}"}


# ---------------------------------------------------------------------------
# Database connectivity
# ---------------------------------------------------------------------------

def test_database_connection():
    """Verify we can connect to Supabase PostgreSQL."""
    db = SessionLocal()
    try:
        result = db.execute(text("SELECT 1")).scalar()
        assert result == 1
        print("PASS: Database connection to Supabase PostgreSQL works")
    finally:
        db.close()


def test_tables_exist():
    """Verify all expected tables exist in the database."""
    expected = [
        "profiles", "problems", "problem_analyses", "patterns",
        "problem_patterns", "solutions", "test_cases", "execution_results",
        "learning_records", "agent_runs",
    ]
    db = SessionLocal()
    try:
        for table in expected:
            count = db.execute(
                text("SELECT to_regclass(:t)"), {"t": f"public.{table}"}
            ).scalar()
            assert count is not None, f"Table {table} missing"
        print("PASS: All 10 tables exist in Supabase")
    finally:
        db.close()


# ---------------------------------------------------------------------------
# CRUD tests
# ---------------------------------------------------------------------------

def test_problem_crud():
    """Test full CRUD lifecycle for problems."""
    user_id = str(uuid4())
    headers = _auth_headers(user_id)

    # CREATE
    payload = {
        "title": "Two Sum",
        "platform": "leetcode",
        "problem_url": "https://leetcode.com/problems/two-sum/",
        "description": "Given an array of integers nums and an integer target, return indices of the two numbers that add up to target.",
        "difficulty": "easy",
        "constraints": [],
        "examples": [],
        "tags": ["array", "hash-table"],
    }
    resp = client.post("/api/v1/problems", json=payload, headers=headers)
    assert resp.status_code == 201, resp.text
    problem = resp.json()
    assert problem["title"] == "Two Sum"
    assert problem["platform"] == "leetcode"
    assert UUID(problem["id"])
    assert UUID(problem["user_id"]) == UUID(user_id)
    problem_id = problem["id"]
    print("PASS: Problem created")

    # READ (list)
    resp = client.get("/api/v1/problems", headers=headers)
    assert resp.status_code == 200, resp.text
    problems = resp.json()
    assert len(problems) >= 1
    assert any(p["id"] == problem_id for p in problems)
    print("PASS: Problems listed")

    # READ (single)
    resp = client.get(f"/api/v1/problems/{problem_id}", headers=headers)
    assert resp.status_code == 200, resp.text
    fetched = resp.json()
    assert fetched["id"] == problem_id
    assert fetched["title"] == "Two Sum"
    print("PASS: Problem retrieved")

    # UPDATE
    update_payload = {"difficulty": "medium", "tags": ["array", "hash-table", "easy"]}
    resp = client.put(f"/api/v1/problems/{problem_id}", json=update_payload, headers=headers)
    assert resp.status_code == 200, resp.text
    updated = resp.json()
    assert updated["difficulty"] == "medium"
    assert "easy" in updated["tags"]
    print("PASS: Problem updated")

    # DELETE
    resp = client.delete(f"/api/v1/problems/{problem_id}", headers=headers)
    assert resp.status_code == 204, resp.text

    resp = client.get(f"/api/v1/problems/{problem_id}", headers=headers)
    assert resp.status_code == 404, resp.text
    print("PASS: Problem deleted")


def test_user_data_isolation():
    """Verify users cannot access other users' problems."""
    user_a = str(uuid4())
    user_b = str(uuid4())
    headers_a = _auth_headers(user_a)
    headers_b = _auth_headers(user_b)

    # User A creates a problem
    payload = {
        "title": "User A Problem",
        "platform": "leetcode",
        "description": "Private problem owned by user A",
        "difficulty": "easy",
        "constraints": [],
        "examples": [],
        "tags": [],
    }
    resp = client.post("/api/v1/problems", json=payload, headers=headers_a)
    assert resp.status_code == 201, resp.text
    problem_id = resp.json()["id"]

    # User B tries to read User A's problem — should be blocked by RLS
    resp = client.get(f"/api/v1/problems/{problem_id}", headers=headers_b)
    assert resp.status_code == 404, f"Expected 404, got {resp.status_code}: {resp.text}"
    print("PASS: User B cannot access User A's problem (RLS enforced)")

    # User B tries to list problems — should not see User A's problem
    resp = client.get("/api/v1/problems", headers=headers_b)
    assert resp.status_code == 200, resp.text
    problems = resp.json()
    assert not any(p["id"] == problem_id for p in problems)
    print("PASS: User B cannot list User A's problem (RLS enforced)")


# ---------------------------------------------------------------------------
# Auth / Me endpoint
# ---------------------------------------------------------------------------

def test_me_endpoint():
    """Test the /api/v1/me endpoint returns the current user."""
    user_id = str(uuid4())
    headers = _auth_headers(user_id)

    resp = client.get("/api/v1/me", headers=headers)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["id"] == user_id
    print("PASS: /me endpoint returns current user")


def test_missing_auth_rejected():
    """Test that requests without auth are rejected."""
    resp = client.get("/api/v1/me")
    assert resp.status_code in (401, 403), resp.text  # FastAPI HTTPBearer returns 401 (or 403 in older versions)
    print("PASS: Missing auth rejected")


# ---------------------------------------------------------------------------
# Analysis CRUD
# ---------------------------------------------------------------------------

def test_problem_analysis_crud():
    """Test creating and retrieving problem analyses."""
    user_id = str(uuid4())
    headers = _auth_headers(user_id)

    # Create a problem first
    payload = {
        "title": "Test Problem",
        "platform": "leetcode",
        "description": "Test description",
        "difficulty": "easy",
        "constraints": [],
        "examples": [],
        "tags": [],
    }
    resp = client.post("/api/v1/problems", json=payload, headers=headers)
    assert resp.status_code == 201, resp.text
    problem_id = resp.json()["id"]

    # Create an analysis
    analysis_payload = {
        "problem_id": problem_id,
        "analysis": {
            "objective": "Find two numbers that sum to target",
            "primary_pattern": "Hash Table",
            "complexity": "O(n)",
        },
        "model": "llama-3.1-8b-instant",
        "provider": "groq",
    }
    resp = client.post(
        f"/api/v1/problems/{problem_id}/analyze",
        json=analysis_payload,
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    analysis = resp.json()
    assert analysis["problem_id"] == problem_id
    assert analysis["analysis"]["primary_pattern"] == "Hash Table"
    assert analysis["provider"] == "groq"
    print("PASS: Problem analysis created")

    # List analyses
    resp = client.get(
        f"/api/v1/problems/{problem_id}/analysis", headers=headers
    )
    assert resp.status_code == 200, resp.text
    analyses = resp.json()
    assert len(analyses) >= 1
    assert analyses[0]["id"] == analysis["id"]
    print("PASS: Problem analyses listed")


# ---------------------------------------------------------------------------
# Solution CRUD
# ---------------------------------------------------------------------------

def test_solution_crud():
    """Test creating and retrieving solutions."""
    user_id = str(uuid4())
    headers = _auth_headers(user_id)

    payload = {
        "title": "Test Problem",
        "platform": "leetcode",
        "description": "Test description",
        "difficulty": "easy",
        "constraints": [],
        "examples": [],
        "tags": [],
    }
    resp = client.post("/api/v1/problems", json=payload, headers=headers)
    assert resp.status_code == 201, resp.text
    problem_id = resp.json()["id"]

    solution_payload = {
        "problem_id": problem_id,
        "approach_type": "brute_force",
        "language": "python",
        "source_code": "def two_sum(nums, target):\n    pass",
        "explanation": "Brute force approach",
        "time_complexity": "O(n^2)",
        "space_complexity": "O(1)",
        "is_ai_generated": True,
    }
    resp = client.post(
        f"/api/v1/problems/{problem_id}/solutions",
        json=solution_payload,
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    solution = resp.json()
    assert solution["approach_type"] == "brute_force"
    assert solution["language"] == "python"
    assert solution["is_ai_generated"] is True
    print("PASS: Solution created")

    resp = client.get(f"/api/v1/problems/{problem_id}/solutions", headers=headers)
    assert resp.status_code == 200, resp.text
    solutions = resp.json()
    assert len(solutions) >= 1
    print("PASS: Solutions listed")


# ---------------------------------------------------------------------------
# Learning records
# ---------------------------------------------------------------------------

def test_learning_record_crud():
    """Test creating and retrieving learning records."""
    user_id = str(uuid4())
    headers = _auth_headers(user_id)

    payload = {
        "title": "Test Problem",
        "platform": "leetcode",
        "description": "Test description",
        "difficulty": "easy",
        "constraints": [],
        "examples": [],
        "tags": [],
    }
    resp = client.post("/api/v1/problems", json=payload, headers=headers)
    assert resp.status_code == 201, resp.text
    problem_id = resp.json()["id"]

    record_payload = {
        "problem_id": problem_id,
        "status": "attempted_independently",
        "independent_attempt": True,
        "hint_count": 0,
        "user_notes": "Used hash map approach",
        "confidence_rating": 4,
    }
    resp = client.post(
        "/api/v1/learning-records", json=record_payload, headers=headers
    )
    assert resp.status_code == 201, resp.text
    record = resp.json()
    assert record["status"] == "attempted_independently"
    assert record["independent_attempt"] is True
    assert record["confidence_rating"] == 4
    print("PASS: Learning record created")

    resp = client.get("/api/v1/learning-records", headers=headers)
    assert resp.status_code == 200, resp.text
    records = resp.json()
    assert len(records) >= 1
    print("PASS: Learning records listed")
