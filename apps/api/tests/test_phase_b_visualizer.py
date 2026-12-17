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


def test_infer_preferred_visualizer_type_and_misclassified_graph_retry():
    import asyncio
    import json
    from unittest.mock import AsyncMock, MagicMock
    from app.agents.visual_trace_generator import (
        VisualTraceGenerator,
        infer_preferred_visualizer_type,
    )
    from app.agents.audio_explainer import AudioExplainerGenerator
    from app.providers.base import LLMResponse

    # 1. Codeforces 2205F case: primary_pattern="Divide and Conquer", tags include dsu + graphs
    assert (
        infer_preferred_visualizer_type(
            tags=["data structures", "divide and conquer", "dsu", "graphs"],
            primary_pattern="Divide and Conquer",
        )
        == "graph"
    )
    assert infer_preferred_visualizer_type(tags=["trees", "dfs"]) == "tree"
    assert infer_preferred_visualizer_type(tags=["dp", "matrix"]) == "dp_grid"
    # Word-boundary guard: 'most' should not match 'mst'
    assert infer_preferred_visualizer_type(tags=["greedy"], primary_pattern="Most frequent elements") is None

    # 2. VisualTraceGenerator retries once if LLM ignores graph requirement and emits array
    bad_array_json = json.dumps(
        {
            "visualizer_type": "array",
            "pattern_name": "Divide and Conquer",
            "input_summary": "a = [4, 1, 3, 2, 4]",
            "array_elements": ["4", "1", "3", "2", "4"],
            "steps": [
                {"step": 0, "title": "Init", "narration": "Array start", "highlight_indices": [0]},
                {"step": 1, "title": "Done", "narration": "Array end", "highlight_indices": [4]},
            ],
        }
    )
    good_graph_json = json.dumps(
        {
            "visualizer_type": "graph",
            "pattern_name": "Divide and Conquer + DSU",
            "input_summary": "nodes=4, edges=[(0,1),(1,2),(2,3)]",
            "nodes": [{"id": "0", "label": "0"}, {"id": "1", "label": "1"}, {"id": "2", "label": "2"}, {"id": "3", "label": "3"}],
            "edges": [{"source": "0", "target": "1"}, {"source": "1", "target": "2"}, {"source": "2", "target": "3"}],
            "steps": [
                {"step": 0, "title": "Init DSU", "narration": "Each vertex is its own component", "node_states": {"0": "current"}},
                {"step": 1, "title": "Union Edge", "narration": "Merge edge (0,1) across components", "node_states": {"0": "visited", "1": "optimal"}, "active_edges": ["0->1"]},
            ],
        }
    )

    pm = MagicMock()
    pm.generate_with_fallback = AsyncMock(
        side_effect=[
            LLMResponse(content=bad_array_json, model="m1", provider="groq"),
            LLMResponse(content=good_graph_json, model="m1", provider="groq"),
        ]
    )
    gen = VisualTraceGenerator(pm)
    trace = asyncio.run(
        gen.generate_trace(
            problem_title="2205F - Mooclear Reactor 3",
            problem_description="Topics: data structures, divide and conquer, dsu, graphs",
            primary_pattern="Divide and Conquer",
            tags=["data structures", "divide and conquer", "dsu", "graphs"],
        )
    )
    assert pm.generate_with_fallback.await_count == 2
    assert trace["visualizer_type"] == "graph"
    assert len(trace["nodes"]) == 4

    # 3. AudioExplainerGenerator enforces Graph/DSU domain alignment in prompt and stores visualizer_type
    audio_json = json.dumps(
        {
            "headline": "Mooclear Reactor 3 with Graph DSU",
            "key_takeaway": "Divide and conquer over time paired with rollback DSU tracks connected components.",
            "turns": [
                {"speaker": "Alex", "text": "How do edges join components across intervals?", "step_index": 0},
                {"speaker": "Maya", "text": "We union vertices on edges and undo rollbacks when leaving a segment.", "step_index": 0},
                {"speaker": "Alex", "text": "So divide and conquer splits edge lifetimes over the recursion tree?", "step_index": 1},
                {"speaker": "Maya", "text": "Exactly. Each component state rolls back cleanly as recursion unwinds.", "step_index": 1},
            ],
        }
    )
    pm_audio = MagicMock()
    pm_audio.generate_with_fallback = AsyncMock(
        return_value=LLMResponse(content=audio_json, model="m-fast", provider="gemini")
    )
    agen = AudioExplainerGenerator(pm_audio)
    audio = asyncio.run(
        agen.generate_explainer(
            problem_title="2205F - Mooclear Reactor 3",
            problem_description="Topics: data structures, divide and conquer, dsu, graphs",
            primary_pattern="Divide and Conquer",
            visual_steps=trace["steps"],
            synthesize_audio=False,
            tags=["data structures", "divide and conquer", "dsu", "graphs"],
            visualizer_type="graph",
            data_structures=["Disjoint Set Union (DSU)"],
        )
    )
    sent_prompt = pm_audio.generate_with_fallback.call_args.kwargs["prompt"]
    assert "DOMAIN ALIGNMENT (CRITICAL): This is a Graph / DSU problem." in sent_prompt
    assert audio["visualizer_type"] == "graph"
