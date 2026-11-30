"""Execution result data models for API."""
from typing import Optional
from pydantic import BaseModel, Field


class CodeExecutionRequest(BaseModel):
    source_code: str = Field(..., min_length=1, max_length=65536)
    language: str  # "python" or "cpp"
    test_input: Optional[str] = Field(default="", max_length=65536)
    timeout: Optional[int] = Field(default=15, ge=1, le=30)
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
