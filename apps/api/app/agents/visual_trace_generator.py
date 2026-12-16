"""Visual Simulation Trace Generator Agent (Phase B — V3.0).

Generates a deterministic, step-by-step VisualTrace state machine for:
- 'graph': BFS, DFS, Dijkstra, Topological Sort, Union-Find, Shortest Path
- 'tree': Binary Tree, BST, Heap, Trie, Recursion Tree
- 'array': Two Pointers, Sliding Window, Binary Search, Prefix Sum, Monotonic Stack, Hashing
- 'dp_grid': 1D/2D Dynamic Programming, Matrix Traversal, Grid Paths

Supports both default example walkthroughs and user-supplied custom inputs.
"""

import logging
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

from app.providers.base import LLMProvider
from app.providers.manager import ProviderManager
from app.agents.json_utils import parse_agent_json

logger = logging.getLogger(__name__)


# =====================================================================
# Pydantic Schemas for VisualTrace
# =====================================================================

class VisualNode(BaseModel):
    id: str = Field(..., description="Unique node identifier, e.g. '0', 'A', 'root'")
    label: str = Field(..., description="Display text inside the node")
    parent_id: Optional[str] = Field(None, description="For tree visualizers: parent node id (null for root)")


class VisualEdge(BaseModel):
    source: str = Field(..., description="Source node id")
    target: str = Field(..., description="Target node id")
    weight: Optional[str] = Field(None, description="Optional edge weight/label")
    directed: bool = Field(False, description="Whether edge has direction arrow")


class VisualStep(BaseModel):
    step: int = Field(..., description="0-based step index")
    title: str = Field(..., description="Short step headline, e.g. 'Relax edge 0 -> 2'")
    narration: str = Field(..., description="Clear 1-2 sentence explanation of why this state transition happens")
    # Graph / Tree step state
    node_states: Dict[str, str] = Field(
        default_factory=dict,
        description="Map of node_id -> 'unvisited' | 'frontier' | 'current' | 'visited' | 'optimal'",
    )
    active_edges: List[str] = Field(
        default_factory=list,
        description="Highlighted edges formatted as 'source->target'",
    )
    # Array step state
    pointers: Dict[str, int] = Field(
        default_factory=dict,
        description="Named pointer indices for array visualizer, e.g. {'L': 0, 'R': 3, 'i': 1}",
    )
    highlight_indices: List[int] = Field(
        default_factory=list,
        description="Highlighted array indices at this step",
    )
    window_range: Optional[List[int]] = Field(
        None,
        description="Optional [start_idx, end_idx] inclusive range for sliding window / subarray",
    )
    # DP Grid step state
    grid_values: Optional[List[List[str]]] = Field(
        None,
        description="2D grid snapshot as strings for dp_grid visualizer",
    )
    active_cell: Optional[List[int]] = Field(
        None,
        description="Current [row, col] cell being computed in dp_grid",
    )
    source_cells: List[List[int]] = Field(
        default_factory=list,
        description="List of [row, col] dependency cells used to compute active_cell",
    )
    formula: Optional[str] = Field(
        None,
        description="Concrete transition equation for this step, e.g. 'dp[1][2] = dp[0][2] + dp[1][1] = 3'",
    )
    # Universal auxiliary state & interactive quiz
    auxiliary_state: Dict[str, Any] = Field(
        default_factory=dict,
        description="Key-value snapshot of auxiliary structures (Queue, Stack, HashMap, Distances, Answer)",
    )
    quiz_question: Optional[str] = Field(
        None,
        description="Optional active-recall question asking what happens in this step",
    )
    quiz_options: List[str] = Field(
        default_factory=list,
        description="2-4 multiple choice options if quiz_question is provided",
    )
    quiz_answer: Optional[str] = Field(
        None,
        description="Exact matching string from quiz_options",
    )


class VisualTraceOutput(BaseModel):
    visualizer_type: Literal["graph", "tree", "array", "dp_grid"] = Field(
        ...,
        description="Best visual simulation layout for this problem",
    )
    pattern_name: str = Field(..., description="DSA pattern being animated")
    input_summary: str = Field(..., description="Concrete input being simulated")
    # Static structure definitions
    nodes: List[VisualNode] = Field(default_factory=list, description="Nodes for graph or tree visualizer")
    edges: List[VisualEdge] = Field(default_factory=list, description="Edges for graph or tree visualizer")
    array_elements: List[str] = Field(default_factory=list, description="Initial array/string elements as strings")
    row_labels: List[str] = Field(default_factory=list, description="Row headers for dp_grid")
    col_labels: List[str] = Field(default_factory=list, description="Column headers for dp_grid")
    steps: List[VisualStep] = Field(..., min_length=2, description="Ordered simulation steps (5 to 10 steps ideal)")


SYSTEM_PROMPT = """You are an expert DSA Algorithm Visualization Engine (like VisuAlgo + 3Blue1Brown).
Given a programming problem, its optimal pattern, and an optional custom input, generate a concrete,
100% mathematically accurate step-by-step VisualTrace JSON object.

Choose `visualizer_type` carefully:
- "graph": For Graph BFS/DFS, Dijkstra, Topological Sort, Union-Find, Shortest Path, Network/Course Schedule problems. Populate `nodes` (4-7 nodes) and `edges`, and update `node_states` ('unvisited' | 'frontier' | 'current' | 'visited' | 'optimal') and `active_edges` ('u->v') at each step.
- "tree": For Binary Trees, BST, Trie, Heap, or Recursion Trees. Populate `nodes` (with `parent_id`) and `edges`, updating `node_states` at each step.
- "dp_grid": For 2D Dynamic Programming, Knapsack, LCS, Edit Distance, or Grid/Matrix paths. Populate `row_labels`, `col_labels`, and at EVERY step provide the full 2D `grid_values` matrix, `active_cell` [r, c], `source_cells` [[r1, c1], ...], and `formula`.
- "array": For Arrays, Strings, Hash Maps, Two Pointers, Sliding Window, Binary Search, Sorting, Kadane's, Monotonic Stack. Populate `array_elements` (5-9 elements) and update `pointers` (e.g. {"L": 0, "R": 4}), `highlight_indices`, and `window_range` [start, end] at each step.

Requirements:
1. Generate between 5 and 9 crystal-clear steps showing initialization, key state transitions, and the final answer.
2. Always populate `auxiliary_state` at every step (e.g., {"hash_map": {"2": 0}, "target": 9, "found": "[0, 1]"} or {"queue": ["2", "3"], "dist": {"0": 0, "2": 1}}).
3. Include a `quiz_question`, 3 `quiz_options`, and `quiz_answer` (exact match to one option) on at least 2 key decision steps so the learner can test their intuition!
4. Return ONLY valid JSON matching the schema."""


class VisualTraceGenerator:
    def __init__(self, provider_manager: ProviderManager):
        self.provider_manager = provider_manager

    async def generate_trace(
        self,
        problem_title: str,
        problem_description: str,
        primary_pattern: Optional[str] = None,
        optimal_code: Optional[str] = None,
        custom_input: Optional[str] = None,
        provider_override: Optional[LLMProvider] = None,
    ) -> Dict[str, Any]:
        prompt = f"""Problem Title: {problem_title}
Detected Pattern: {primary_pattern or "Auto-detect best DSA pattern"}
Problem Statement:
{problem_description[:2500]}
"""
        if optimal_code:
            prompt += f"\nReference Optimal Implementation:\n{optimal_code[:1500]}\n"
        if custom_input and custom_input.strip():
            prompt += f"\nIMPORTANT — Simulate specifically on this Custom User Input:\n{custom_input.strip()}\n"
        else:
            prompt += "\nChoose a small, illustrative example input (e.g., 5-7 array items or 5-6 graph/tree nodes) that clearly demonstrates the algorithm's key insight.\n"

        schema = VisualTraceOutput.model_json_schema()
        response = await self.provider_manager.generate_with_fallback(
            prompt=f"{SYSTEM_PROMPT}\n\n{prompt}",
            schema=schema,
            temperature=0.2,
            tier="heavy",
            provider_override=provider_override,
        )

        trace = parse_agent_json(
            response.content,
            VisualTraceOutput,
            provider=response.provider,
            agent_name="visual_trace_generator",
        )
        out = trace.model_dump()
        out["provider"] = response.provider
        out["model"] = response.model
        return out
