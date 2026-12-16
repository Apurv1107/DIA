"""Secure remote code execution sandbox using Docker containers.

Security requirements (per V2.0):
- Never execute generated code inside the FastAPI application process.
- Network isolation: no network access inside container.
- CPU and memory restrictions.
- Execution timeouts enforced.
- Filesystem restrictions: read-only root, temporary working directory only.
- Non-root execution.
- Temporary execution environments (container removed after each run).

Supported languages: Python, C++.
"""

import subprocess
import uuid
import os
import tempfile
import shutil
import json
import logging
from typing import Optional, Dict, Any
from pathlib import Path

logger = logging.getLogger(__name__)

# Container images
PYTHON_IMAGE = "python:3.11-slim"
CPP_IMAGE = "gcc:13"

# Resource limits
DEFAULT_TIMEOUT = 30  # seconds
DEFAULT_MEMORY = "128m"  # 128 MB
DEFAULT_CPUS = "0.5"  # half CPU
DEFAULT_PIDS_LIMIT = "50"
DEFAULT_FSIZE_LIMIT = "10485760:10485760"  # 10 MB max written file size
MAX_OUTPUT_BYTES = 65_536


def _truncate_output(raw: Optional[str]) -> str:
    """Cap captured stdout/stderr at MAX_OUTPUT_BYTES UTF-8 bytes to prevent host OOM."""
    if not raw:
        return ""
    encoded = raw.encode("utf-8", errors="replace")
    if len(encoded) <= MAX_OUTPUT_BYTES:
        return raw
    clipped = encoded[:MAX_OUTPUT_BYTES].decode("utf-8", errors="ignore")
    return f"{clipped}\n[output truncated]"


class ExecutionResult:
    """Result of code execution in sandbox."""
    def __init__(
        self,
        status: str,
        stdout: str = "",
        stderr: str = "",
        execution_time_ms: Optional[int] = None,
        memory_usage_kb: Optional[int] = None,
        exit_code: Optional[int] = None,
        error: Optional[str] = None,
    ):
        self.status = status  # "success", "compilation_error", "runtime_error", "timeout", "sandbox_error"
        self.stdout = stdout
        self.stderr = stderr
        self.execution_time_ms = execution_time_ms
        self.memory_usage_kb = memory_usage_kb
        self.exit_code = exit_code
        self.error = error

    def to_dict(self) -> Dict[str, Any]:
        return {
            "status": self.status,
            "stdout": self.stdout,
            "stderr": self.stderr,
            "execution_time_ms": self.execution_time_ms,
            "memory_usage_kb": self.memory_usage_kb,
            "exit_code": self.exit_code,
            "error": self.error,
        }


class SandboxError(Exception):
    """Raised when sandbox infrastructure fails."""
    pass


def _docker_available() -> bool:
    """Check if Docker daemon is available."""
    try:
        result = subprocess.run(
            ["docker", "info"],
            capture_output=True,
            text=True,
            timeout=10,
        )
        return result.returncode == 0
    except (subprocess.TimeoutExpired, FileNotFoundError):
        return False


def execute_python(
    source_code: str,
    test_input: str = "",
    timeout: int = DEFAULT_TIMEOUT,
    memory: str = DEFAULT_MEMORY,
    cpus: str = DEFAULT_CPUS,
) -> ExecutionResult:
    """Execute Python code in an isolated Docker container.

    Security: container has no network, limited CPU/memory, read-only root FS,
    non-root user, temporary working directory, removed after execution.
    """
    if not _docker_available():
        return ExecutionResult(
            status="sandbox_error",
            error="Docker daemon not available",
        )

    container_name = f"dia-exec-{uuid.uuid4().hex[:12]}"
    workdir = "/tmp/dia_exec"

    # Write source code to a temp file on host, mount read-only
    host_tmpdir = tempfile.mkdtemp(prefix="dia_exec_")
    try:
        source_path = os.path.join(host_tmpdir, "solution.py")
        with open(source_path, "w") as f:
            f.write(source_code)

        input_path = os.path.join(host_tmpdir, "input.txt")
        with open(input_path, "w") as f:
            f.write(test_input)

        # Build docker run command with security restrictions
        cmd = [
            "docker", "run",
            "-i",
            "--rm",
            "--name", container_name,
            "--memory", memory,
            "--memory-swap", memory,
            "--cpus", cpus,
            "--pids-limit", DEFAULT_PIDS_LIMIT,
            "--ulimit", f"fsize={DEFAULT_FSIZE_LIMIT}",
            "--read-only",
            "--tmpfs", f"{workdir}:noexec,nosuid,size=10m",
            "--tmpfs", "/tmp:noexec,nosuid,size=10m",
            "--network", "none",
            "--cap-drop", "ALL",
            "--security-opt", "no-new-privileges:true",
            "--user", "65534:65534",  # nobody
            "-v", f"{source_path}:{workdir}/solution.py:ro",
            "-v", f"{input_path}:{workdir}/input.txt:ro",
            "-w", workdir,
            PYTHON_IMAGE,
            "python", "solution.py",
        ]

        # Redirect stdin from input file
        with open(input_path, "r") as stdin_file:
            start = __import__("time").time()
            try:
                proc = subprocess.run(
                    cmd,
                    stdin=stdin_file,
                    capture_output=True,
                    text=True,
                    timeout=timeout,
                )
                elapsed_ms = int((__import__("time").time() - start) * 1000)
            except subprocess.TimeoutExpired:
                # Attempt to kill the container
                subprocess.run(
                    ["docker", "kill", container_name],
                    capture_output=True,
                    timeout=5,
                )
                return ExecutionResult(
                    status="timeout",
                    error=f"Execution exceeded {timeout}s timeout",
                    execution_time_ms=timeout * 1000,
                )

        return ExecutionResult(
            status="success" if proc.returncode == 0 else "runtime_error",
            stdout=_truncate_output(proc.stdout),
            stderr=_truncate_output(proc.stderr),
            execution_time_ms=elapsed_ms,
            exit_code=proc.returncode,
        )

    except SandboxError:
        raise
    except Exception:
        logger.exception("Python sandbox execution failed")
        return ExecutionResult(
            status="sandbox_error",
            error="Sandbox execution failed. Please retry.",
        )
    finally:
        # Cleanup host temp dir
        shutil.rmtree(host_tmpdir, ignore_errors=True)
        # Ensure container is removed cleanly
        try:
            subprocess.run(
                ["docker", "rm", "-f", container_name],
                capture_output=True,
                timeout=5,
            )
        except Exception:
            pass


def execute_cpp(
    source_code: str,
    test_input: str = "",
    timeout: int = DEFAULT_TIMEOUT,
    memory: str = DEFAULT_MEMORY,
    cpus: str = DEFAULT_CPUS,
) -> ExecutionResult:
    """Compile and execute C++ code in an isolated Docker container.

    Compilation and execution happen in separate restricted containers.
    """
    if not _docker_available():
        return ExecutionResult(
            status="sandbox_error",
            error="Docker daemon not available",
        )

    container_name = f"dia-exec-{uuid.uuid4().hex[:12]}"
    workdir = "/tmp/dia_exec"

    host_tmpdir = tempfile.mkdtemp(prefix="dia_exec_")
    try:
        source_path = os.path.join(host_tmpdir, "solution.cpp")
        with open(source_path, "w") as f:
            f.write(source_code)

        input_path = os.path.join(host_tmpdir, "input.txt")
        with open(input_path, "w") as f:
            f.write(test_input)

        binary_name = "solution"

        # Step 1: Compile with explicit chmod so non-root 65534 can execute binary on Linux/Windows mounts
        compile_cmd = [
            "docker", "run",
            "--rm",
            "--name", f"{container_name}-compile",
            "--memory", memory,
            "--memory-swap", memory,
            "--cpus", cpus,
            "--pids-limit", DEFAULT_PIDS_LIMIT,
            "--ulimit", f"fsize={DEFAULT_FSIZE_LIMIT}",
            "--read-only",
            "--tmpfs", "/tmp:nosuid,size=64m",
            "--network", "none",
            "--cap-drop", "ALL",
            "--security-opt", "no-new-privileges:true",
            "--user", "65534:65534",
            "-v", f"{source_path}:/src/solution.cpp:ro",
            "-v", f"{host_tmpdir}:/out:rw",
            "-w", "/src",
            CPP_IMAGE,
            "sh", "-c", f"g++ -O2 -std=c++20 /src/solution.cpp -o /out/{binary_name} && chmod 755 /out/{binary_name}",
        ]

        try:
            compile_proc = subprocess.run(
                compile_cmd,
                capture_output=True,
                text=True,
                timeout=timeout,
            )
        except subprocess.TimeoutExpired:
            subprocess.run(
                ["docker", "kill", f"{container_name}-compile"],
                capture_output=True,
                timeout=5,
            )
            return ExecutionResult(
                status="timeout",
                error=f"Compilation exceeded {timeout}s timeout",
                execution_time_ms=timeout * 1000,
            )

        if compile_proc.returncode != 0:
            return ExecutionResult(
                status="compilation_error",
                stderr=_truncate_output(compile_proc.stderr),
                exit_code=compile_proc.returncode,
            )

        # Step 2: Execute compiled binary inside read-only container
        run_dir = "/app_run"
        exec_cmd = [
            "docker", "run",
            "-i",
            "--rm",
            "--name", container_name,
            "--memory", memory,
            "--memory-swap", memory,
            "--cpus", cpus,
            "--pids-limit", DEFAULT_PIDS_LIMIT,
            "--ulimit", f"fsize={DEFAULT_FSIZE_LIMIT}",
            "--read-only",
            "--tmpfs", "/tmp:noexec,nosuid,size=10m",
            "--network", "none",
            "--cap-drop", "ALL",
            "--security-opt", "no-new-privileges:true",
            "--user", "65534:65534",
            "-v", f"{host_tmpdir}:{run_dir}:ro",
            "-w", run_dir,
            CPP_IMAGE,
            f"{run_dir}/{binary_name}",
        ]

        with open(input_path, "r") as stdin_file:
            start = __import__("time").time()
            try:
                proc = subprocess.run(
                    exec_cmd,
                    stdin=stdin_file,
                    capture_output=True,
                    text=True,
                    timeout=timeout,
                )
                elapsed_ms = int((__import__("time").time() - start) * 1000)
            except subprocess.TimeoutExpired:
                subprocess.run(
                    ["docker", "kill", container_name],
                    capture_output=True,
                    timeout=5,
                )
                return ExecutionResult(
                    status="timeout",
                    error=f"Execution exceeded {timeout}s timeout",
                    execution_time_ms=timeout * 1000,
                )

        return ExecutionResult(
            status="success" if proc.returncode == 0 else "runtime_error",
            stdout=_truncate_output(proc.stdout),
            stderr=_truncate_output(proc.stderr),
            execution_time_ms=elapsed_ms,
            exit_code=proc.returncode,
        )

    except Exception:
        logger.exception("C++ sandbox execution failed")
        return ExecutionResult(
            status="sandbox_error",
            error="Sandbox execution failed. Please retry.",
        )
    finally:
        shutil.rmtree(host_tmpdir, ignore_errors=True)
        try:
            subprocess.run(
                ["docker", "rm", "-f", container_name, f"{container_name}-compile"],
                capture_output=True,
                timeout=5,
            )
        except Exception:
            pass


def execute_code(
    source_code: str,
    language: str,
    test_input: str = "",
    timeout: int = DEFAULT_TIMEOUT,
    memory: str = DEFAULT_MEMORY,
    cpus: str = DEFAULT_CPUS,
) -> ExecutionResult:
    """Execute source code in the sandbox.

    Args:
        source_code: The source code to execute.
        language: "python" or "cpp".
        test_input: Input to feed to the program via stdin.
        timeout: Execution timeout in seconds.
        memory: Memory limit (e.g., "128m").
        cpus: CPU limit (e.g., "0.5").

    Returns:
        ExecutionResult with status, output, and metadata.
    """
    language = language.lower()
    if language == "python":
        return execute_python(source_code, test_input, timeout, memory, cpus)
    elif language == "cpp":
        return execute_cpp(source_code, test_input, timeout, memory, cpus)
    else:
        return ExecutionResult(
            status="sandbox_error",
            error=f"Unsupported language: {language}",
        )
