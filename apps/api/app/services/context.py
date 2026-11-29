"""Shared orchestration context for multi-agent collaboration.

Passed between agents so they can read outputs from previous agents
and write hints for subsequent agents.
"""

from typing import Any, Dict, Optional, List


class OrchestrationContext:
    """Shared context passed between agents for collaboration.

    Agents can read outputs from previous agents and write hints
    for subsequent agents.
    """

    def __init__(self):
        self.analysis: Optional[Dict[str, Any]] = None
        self.pattern_detection: Optional[Dict[str, Any]] = None
        self.solutions: Optional[List[Dict[str, Any]]] = None
        self.complexity: Optional[Dict[str, Any]] = None
        self.explanation: Optional[Dict[str, Any]] = None
        self.recommendations: Optional[Dict[str, Any]] = None
        self.hints: Dict[str, Any] = {}  # Agent-to-agent hints
        self.skip_reasons: Dict[str, str] = {}  # Why an agent was skipped
        self.retry_count: Dict[str, int] = {}  # Retry counts per agent
        self.usage_by_agent: Dict[str, Dict[str, Any]] = {}  # Token/provider telemetry per agent

    def record_usage(
        self,
        agent_name: str,
        provider: str,
        model: str,
        input_tokens: Optional[int],
        output_tokens: Optional[int],
    ) -> None:
        prev = self.usage_by_agent.get(agent_name, {})
        prev_in = prev.get("input_tokens") or 0
        prev_out = prev.get("output_tokens") or 0
        self.usage_by_agent[agent_name] = {
            "provider": provider,
            "model": model,
            "input_tokens": prev_in + (input_tokens or 0) if (input_tokens is not None or prev_in) else None,
            "output_tokens": prev_out + (output_tokens or 0) if (output_tokens is not None or prev_out) else None,
        }
