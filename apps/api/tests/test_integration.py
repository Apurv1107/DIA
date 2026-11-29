"""Phase 4: End-to-end integration tests."""
import pytest
from uuid import UUID, uuid4
from fastapi.testclient import TestClient
from unittest.mock import patch, AsyncMock, MagicMock
from app.main import app
from app.database.session import SessionLocal, engine
from app.models import Profile
from app.providers.manager import ProviderManager
from app.services.orchestration import OrchestrationService
from app.api.routes import init_orchestration

pytestmark = pytest.mark.skipif(
    engine is None,
    reason="DATABASE_URL not configured",
)

client = TestClient(app)
_CREATED_USER_IDS = []


@pytest.fixture(scope="module", autouse=True)
def cleanup_integration_profiles():
    yield
    if SessionLocal is not None and _CREATED_USER_IDS:
        db = SessionLocal()
        try:
            db.query(Profile).filter(Profile.id.in_(_CREATED_USER_IDS)).delete(synchronize_session=False)
            db.commit()
        finally:
            db.close()


def _make_token(user_id: str) -> str:
    from jose import jwt
    from app.core.config import settings
    return jwt.encode({"sub": user_id}, settings.JWT_SECRET_KEY, algorithm="HS256")


def _auth_headers(user_id: str):
    db = SessionLocal()
    try:
        if not db.query(Profile).filter(Profile.id == user_id).first():
            db.add(Profile(id=user_id, email=f"inttest_{user_id}@example.com", password_hash="hashed_pw"))
            db.commit()
            _CREATED_USER_IDS.append(user_id)
    finally:
        db.close()
    return {"Authorization": f"Bearer {_make_token(user_id)}"}


def test_analytics_endpoints_with_data():
    """Test analytics endpoints return correct structure with seeded data."""
    user_id = str(uuid4())
    headers = _auth_headers(user_id)

    # Create a problem first
    problem_payload = {
        "title": "Two Sum",
        "platform": "leetcode",
        "problem_url": "https://leetcode.com/problems/two-sum/",
        "description": "Find two numbers that add up to target",
        "difficulty": "easy",
        "constraints": [],
        "examples": [],
        "tags": ["array", "hash-table"],
    }
    resp = client.post("/api/v1/problems", json=problem_payload, headers=headers)
    assert resp.status_code == 201, resp.text
    problem_id = resp.json()["id"]

    # Create a solution (non-AI, independently solved)
    solution_payload = {
        "problem_id": problem_id,
        "approach_type": "brute_force",
        "language": "python",
        "source_code": "def two_sum(nums, target): pass",
        "is_ai_generated": False,
    }
    resp = client.post(
        f"/api/v1/problems/{problem_id}/solutions",
        json=solution_payload,
        headers=headers,
    )
    assert resp.status_code == 201, resp.text

    # Create a learning record
    record_payload = {
        "problem_id": problem_id,
        "status": "solved_independently",
        "independent_attempt": True,
        "hint_count": 0,
        "confidence_rating": 5,
    }
    resp = client.post("/api/v1/learning-records", json=record_payload, headers=headers)
    assert resp.status_code == 201, resp.text

    # Test analytics overview
    resp = client.get("/api/v1/analytics", headers=headers)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["total_problems"] >= 1
    assert data["independent_solutions"] >= 1
    assert data["solved_independently"] >= 1
    assert "success_rate" in data
    assert "difficulty_distribution" in data
    assert "platform_distribution" in data
    assert "approach_distribution" in data
    print("PASS: Analytics overview endpoint works")

    # Test patterns analytics
    resp = client.get("/api/v1/analytics/patterns", headers=headers)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert "patterns" in data
    print("PASS: Analytics patterns endpoint works")

    # Test progress analytics
    resp = client.get("/api/v1/analytics/progress", headers=headers)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert isinstance(data, list)
    print("PASS: Analytics progress endpoint works")


def test_user_data_isolation_analytics():
    """Verify analytics only show the current user's data."""
    user_a = str(uuid4())
    user_b = str(uuid4())
    headers_a = _auth_headers(user_a)
    headers_b = _auth_headers(user_b)

    # User A creates a problem
    resp = client.post(
        "/api/v1/problems",
        json={
            "title": "User A Problem",
            "platform": "leetcode",
            "description": "Private",
            "difficulty": "easy",
            "constraints": [],
            "examples": [],
            "tags": [],
        },
        headers=headers_a,
    )
    assert resp.status_code == 201, resp.text

    # User B's analytics should not see User A's problem
    resp = client.get("/api/v1/analytics", headers=headers_b)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["total_problems"] == 0, f"Expected 0, got {data['total_problems']}"
    print("PASS: Analytics respects user data isolation")


@patch("app.api.routes._orchestration_service")
def test_analyze_full_endpoint_structure(mock_orchestration):
    """Test /analyze-full endpoint returns proper structure when orchestrator works."""
    user_id = str(uuid4())
    headers = _auth_headers(user_id)

    # Create a problem
    resp = client.post(
        "/api/v1/problems",
        json={
            "title": "Test Problem",
            "platform": "leetcode",
            "description": "Test",
            "difficulty": "easy",
            "constraints": [],
            "examples": [],
            "tags": [],
        },
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    problem_id = resp.json()["id"]

    # Mock the orchestration service
    mock_result = {
        "problem_id": problem_id,
        "analysis": {
            "objective": "Test",
            "inputs": "Test",
            "outputs": "Test",
            "difficulty_assessment": "easy",
        },
        "pattern_detection": {
            "primary_pattern": "Hash Table",
            "confidence_score": 0.9,
        },
        "solutions": [],
        "complexity": {},
        "explanation": {},
        "recommendations": {},
        "provider": "groq",
        "model": "qwen/qwen3.8-27b",
    }
    mock_orchestration.analyze_problem = AsyncMock(return_value=mock_result)

    resp = client.post(f"/api/v1/problems/{problem_id}/analyze-full", headers=headers)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["problem_id"] == problem_id
    assert data["provider"] == "groq"
    assert data["analysis"]["objective"] == "Test"
    print("PASS: /analyze-full endpoint returns correct structure")


def test_complete_user_workflow():
    """Test complete user workflow: import → analyze → learn → analytics."""
    user_id = str(uuid4())
    headers = _auth_headers(user_id)

    # 1. Import a problem
    resp = client.post(
        "/api/v1/problems",
        json={
            "title": "Workflow Test Problem",
            "platform": "leetcode",
            "problem_url": "https://leetcode.com/problems/test/",
            "description": "A test problem for workflow verification",
            "difficulty": "medium",
            "constraints": ["n <= 1000"],
            "examples": [{"input": "[1,2,3]", "output": "6"}],
            "tags": ["array"],
        },
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    problem = resp.json()
    problem_id = problem["id"]
    print("PASS: Step 1 - Problem imported")

    # 2. List problems (should include the new one)
    resp = client.get("/api/v1/problems", headers=headers)
    assert resp.status_code == 200, resp.text
    problems = resp.json()
    assert any(p["id"] == problem_id for p in problems)
    print("PASS: Step 2 - Problem listed")

    # 3. Create a learning record
    resp = client.post(
        "/api/v1/learning-records",
        json={
            "problem_id": problem_id,
            "status": "attempted_independently",
            "independent_attempt": True,
            "hint_count": 1,
            "confidence_rating": 3,
        },
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    print("PASS: Step 3 - Learning record created")

    # 4. Update learning record to solved
    resp = client.post(
        "/api/v1/learning-records",
        json={
            "problem_id": problem_id,
            "status": "solved_independently",
            "independent_attempt": True,
            "hint_count": 0,
            "confidence_rating": 5,
        },
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    print("PASS: Step 4 - Learning record updated to solved")

    # 5. Check analytics reflects the workflow
    resp = client.get("/api/v1/analytics", headers=headers)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["total_problems"] >= 1
    assert data["solved_independently"] >= 1
    print("PASS: Step 5 - Analytics reflects workflow")

    # 6. Verify user isolation - another user sees nothing
    user_b = str(uuid4())
    headers_b = _auth_headers(user_b)
    resp = client.get("/api/v1/problems", headers=headers_b)
    assert resp.status_code == 200, resp.text
    assert len(resp.json()) == 0
    print("PASS: Step 6 - User data isolation verified")

    print("\nComplete user workflow PASSED")
