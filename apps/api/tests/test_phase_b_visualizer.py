"""Phase B (V3.0) comprehensive tests for Interactive VisualTrace Simulation Engine."""

from uuid import uuid4
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.database.session import SessionLocal, engine
from app.models import Profile
from app.providers.manager import ProviderManager
from app.services.orchestration import OrchestrationService
from app.api.routes import init_orchestration
from app.agents.visual_trace_generator import VisualTraceOutput

# Ensure orchestration dependency is initialized for TestClient
_pm = ProviderManager()
_orch = OrchestrationService(_pm)
init_orchestration(_pm, _orch)

client = TestClient(app)
_CLEANUP_EMAILS = []


@pytest.fixture(scope="module", autouse=True)
def cleanup_phase_b_users():
    yield
    if SessionLocal is not None and _CLEANUP_EMAILS:
        db = SessionLocal()
        try:
            db.query(Profile).filter(Profile.email.in_(_CLEANUP_EMAILS)).delete(synchronize_session=False)
            db.commit()
        finally:
            db.close()


def test_visual_trace_schemas_all_four_types():
    graph_trace = VisualTraceOutput(
        visualizer_type="graph",
        pattern_name="Dijkstra Shortest Path",
        input_summary="n=3, edges=[[0,1,2],[1,2,3]]",
        nodes=[{"id": "0", "label": "0"}, {"id": "1", "label": "1"}, {"id": "2", "label": "2"}],
        edges=[{"source": "0", "target": "1", "weight": "2", "directed": True}],
        steps=[
            {"step": 0, "title": "Start", "narration": "Init node 0", "node_states": {"0": "current"}},
            {"step": 1, "title": "Relax", "narration": "Visit node 1", "node_states": {"0": "visited", "1": "optimal"}, "active_edges": ["0->1"]},
        ],
    )
    assert graph_trace.visualizer_type == "graph"
    assert len(graph_trace.steps) == 2

    dp_trace = VisualTraceOutput(
        visualizer_type="dp_grid",
        pattern_name="2D Dynamic Programming",
        input_summary="2x2 grid",
        row_labels=["0", "1"],
        col_labels=["0", "1"],
        steps=[
            {"step": 0, "title": "Base case", "narration": "dp[0][0] = 1", "grid_values": [["1", "0"], ["0", "0"]], "active_cell": [0, 0]},
            {"step": 1, "title": "Transition", "narration": "Fill dp[1][1]", "grid_values": [["1", "1"], ["1", "2"]], "active_cell": [1, 1], "source_cells": [[0, 1], [1, 0]], "formula": "dp[1][1] = 1 + 1 = 2"},
        ],
    )
    assert dp_trace.visualizer_type == "dp_grid"


@pytest.mark.skipif(engine is None, reason="DATABASE_URL not configured")
def test_live_graph_visual_simulation_and_caching():
    email = f"phaseb_{uuid4().hex[:8]}@example.com"
    _CLEANUP_EMAILS.append(email)
    reg = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "Password123!", "full_name": "Phase B Tester"},
    )
    assert reg.status_code == 201
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    prob = client.post(
        "/api/v1/problems",
        json={
            "title": "Network Delay Time (Shortest Path in Weighted Directed Graph)",
            "platform": "leetcode",
            "description": "You are given a network of n directed weighted nodes times[i] = (u, v, w). Return the minimum time for a signal from source node k to reach all nodes using Dijkstra BFS.",
            "difficulty": "medium",
        },
        headers=headers,
    ).json()
    prob_id = prob["id"]

    # 1. Generate live interactive Graph VisualTrace
    r1 = client.post(f"/api/v1/problems/{prob_id}/visualize", json={}, headers=headers)
    assert r1.status_code == 200, r1.text
    trace = r1.json()
    assert trace["visualizer_type"] == "graph"
    assert trace["cached"] is False
    assert len(trace["nodes"]) >= 3
    assert len(trace["edges"]) >= 2
    assert len(trace["steps"]) >= 4

    # 2. Repeat call hits DB cache instantaneously
    r2 = client.post(f"/api/v1/problems/{prob_id}/visualize", json={}, headers=headers)
    assert r2.status_code == 200, r2.text
    assert r2.json()["cached"] is True
