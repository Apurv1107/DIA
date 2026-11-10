"""Execution result data models for API."""
from typing import Optional
from pydantic import BaseModel


class CodeExecutionRequest(BaseModel):
    source_code: str
    language: str  # "python" or "cpp"
    test_input: Optional[str] = ""
    timeout: Optional[int] = 30
    memory: Optional[str] = "128m"
    cpus: Optional[str] = "0.5"


class CodeExecutionResponse(BaseModel):
    status: str  # success, compilation_error, runtime_error, timeout, sandbox_error
    stdout: Optional[str] = ""
    stderr: Optional[str] = ""
    execution_time_ms: Optional[int] = None
    memory_usage_kb: Optional[int] = None
    exit_code: Optional[int] = None
    error: Optional[str] = None
