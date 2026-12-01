"""Live Docker Sandbox & API Container Integration Tests.

Verifies:
1. Docker daemon accessibility (_docker_available)
2. Isolated Python container execution with stdin & stdout capture
3. Timeout enforcement killing runaway infinite loops
4. Network isolation (--network none blocks outbound TCP connections)
5. Least-privilege container hardening (non-root uid=65534 & --read-only root FS)
6. Isolated two-step C++ compilation + execution with stdin
7. C++ compilation error diagnostics
8. Full `apps/api/Dockerfile` build + live `/health` & security headers check
"""

import subprocess
import time
import uuid
from pathlib import Path

import httpx
import pytest

from app.execution.sandbox import _docker_available, execute_code

pytestmark = pytest.mark.skipif(
    not _docker_available(),
    reason="Docker daemon is not running; start Docker Desktop to run container tests.",
)


def test_docker_daemon_is_available():
    assert _docker_available() is True


def test_docker_python_execution_with_stdin():
    result = execute_code(
        source_code="a = int(input())\nb = int(input())\nprint(a + b)\n",
        language="python",
        test_input="17\n25\n",
        timeout=20,
    )
    assert result.status == "success", f"Python sandbox failed: {result.error or result.stderr}"
    assert result.stdout.strip() == "42"
    assert result.exit_code == 0


def test_docker_python_timeout_kills_infinite_loop():
    result = execute_code(
        source_code="while True:\n    pass\n",
        language="python",
        timeout=3,
    )
    assert result.status == "timeout"
    assert "timeout" in (result.error or "").lower()


def test_docker_python_network_isolation():
    code = (
        "import socket\n"
        "try:\n"
        "    s = socket.create_connection(('1.1.1.1', 80), timeout=2)\n"
        "    print('NETWORK_REACHABLE')\n"
        "except Exception as exc:\n"
        "    print('NETWORK_BLOCKED:' + type(exc).__name__)\n"
    )
    result = execute_code(source_code=code, language="python", timeout=20)
    assert result.status == "success", f"Unexpected error: {result.error or result.stderr}"
    assert "NETWORK_BLOCKED:" in result.stdout
    assert "NETWORK_REACHABLE" not in result.stdout


def test_docker_python_nonroot_and_readonly_rootfs():
    code = (
        "import os\n"
        "print('UID=' + str(os.getuid()))\n"
        "try:\n"
        "    with open('/escape_test.txt', 'w') as f:\n"
        "        f.write('x')\n"
        "    print('FS_WRITABLE')\n"
        "except Exception as exc:\n"
        "    print('FS_READONLY:' + type(exc).__name__)\n"
    )
    result = execute_code(source_code=code, language="python", timeout=20)
    assert result.status == "success", f"Unexpected error: {result.error or result.stderr}"
    assert "UID=65534" in result.stdout
    assert "FS_READONLY:" in result.stdout
    assert "FS_WRITABLE" not in result.stdout


def test_docker_cpp_compile_and_execute_with_stdin():
    cpp_code = (
        "#include <iostream>\n"
        "int main() {\n"
        "    long long a = 0, b = 0;\n"
        "    if (std::cin >> a >> b) std::cout << (a + b) << \"\\n\";\n"
        "    return 0;\n"
        "}\n"
    )
    result = execute_code(
        source_code=cpp_code,
        language="cpp",
        test_input="10 32\n",
        timeout=30,
    )
    assert result.status == "success", f"C++ sandbox failed: {result.error or result.stderr}"
    assert result.stdout.strip() == "42"
    assert result.exit_code == 0


def test_docker_cpp_compilation_error_reported():
    bad_cpp = "int main() { this is invalid c++ syntax }"
    result = execute_code(
        source_code=bad_cpp,
        language="cpp",
        timeout=30,
    )
    assert result.status == "compilation_error"
    assert result.stderr.strip() != ""


def test_api_dockerfile_build_and_live_healthcheck():
    api_dir = Path(__file__).resolve().parents[1]
    image_tag = f"dia-api-docker-test:{uuid.uuid4().hex[:8]}"
    container_name = f"dia-api-test-{uuid.uuid4().hex[:8]}"
    host_port = 18081

    build = subprocess.run(
        ["docker", "build", "-t", image_tag, "."],
        cwd=str(api_dir),
        capture_output=True,
        text=True,
        timeout=300,
    )
    assert build.returncode == 0, f"docker build failed:\n{build.stderr}"

    try:
        run_proc = subprocess.run(
            [
                "docker", "run", "-d", "--rm",
                "--name", container_name,
                "-p", f"{host_port}:8000",
                "-e", "JWT_SECRET_KEY=docker-test-secret-key-minimum-32-chars",
                image_tag,
            ],
            capture_output=True,
            text=True,
            timeout=30,
        )
        assert run_proc.returncode == 0, f"docker run failed:\n{run_proc.stderr}"

        health_res = None
        for _ in range(25):
            try:
                health_res = httpx.get(f"http://127.0.0.1:{host_port}/health", timeout=2.0)
                if health_res.status_code == 200:
                    break
            except Exception:
                time.sleep(0.5)

        assert health_res is not None and health_res.status_code == 200
        assert health_res.json() == {"status": "ok", "service": "dia-api"}
        assert health_res.headers.get("X-Content-Type-Options") == "nosniff"
        assert health_res.headers.get("X-Frame-Options") == "DENY"
        assert health_res.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"
    finally:
        subprocess.run(["docker", "rm", "-f", container_name], capture_output=True, timeout=15)
        subprocess.run(["docker", "rmi", "-f", image_tag], capture_output=True, timeout=15)
