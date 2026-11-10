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
