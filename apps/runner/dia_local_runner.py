#!/usr/bin/env python3
"""DIA Local OS Kernel Companion Runner (User-Device Runtime Bridge).

Binds strictly to 127.0.0.1:47821 and requires a random per-session pairing token
(`X-DIA-Runner-Token`) so ONLY the authorized user's DIA browser tab can compile
and run code natively on the user's own CPU / OS kernel.

Usage:
    python apps/runner/dia_local_runner.py
"""

import json
import os
import secrets
import shutil
import subprocess
import tempfile
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Dict, List, Optional, Tuple

HOST = "127.0.0.1"
PORT = int(os.getenv("DIA_RUNNER_PORT", "47821"))
TIMEOUT_SEC = 10
MAX_BYTES = 65536
ALLOWED_ORIGINS = {
    "http://localhost:3001",
    "http://localhost:3000",
    "https://dia-three-gray.vercel.app",
}

SESSION_TOKEN = secrets.token_urlsafe(24)


def detect_toolchains() -> Dict[str, bool]:
    """Detect available local compilers/interpreters on the user's OS PATH."""
    return {
        "python": bool(shutil.which("python3") or shutil.which("python")),
        "cpp": bool(shutil.which("g++") or shutil.which("clang++")),
        "c": bool(shutil.which("gcc") or shutil.which("clang")),
        "rust": bool(shutil.which("rustc")),
        "java": bool(shutil.which("javac") and shutil.which("java")),
        "javascript": bool(shutil.which("node")),
        "typescript": bool(shutil.which("npx") or shutil.which("node")),
        "gdscript": bool(shutil.which("godot") or shutil.which("godot4")),
        "go": bool(shutil.which("go")),
    }


def _truncate(text: str, limit: int = MAX_BYTES) -> str:
    if len(text) <= limit:
        return text
    return text[:limit] + "\n... [output truncated at 64KB]"


def run_in_temp_dir(language: str, source_code: str, stdin_text: str) -> Dict[str, object]:
    """Compile (if needed) and execute source_code in a throwaway directory via host kernel."""
    if len(source_code.encode("utf-8")) > MAX_BYTES:
        return {"status": "error", "stdout": "", "stderr": "Source code exceeds 64KB limit.", "exit_code": 1, "runtime_ms": 0, "engine": "local-os-kernel"}

    lang = language.lower().strip()
    start = time.perf_counter()

    with tempfile.TemporaryDirectory(prefix="dia_kernel_") as tmpdir:
        tmp = Path(tmpdir)
        compile_cmd: Optional[List[str]] = None
        run_cmd: Optional[List[str]] = None

        if lang == "python":
            py = shutil.which("python3") or shutil.which("python")
            if not py:
                return {"status": "unavailable", "stdout": "", "stderr": "python3/python not found on PATH", "exit_code": 1, "runtime_ms": 0, "engine": "local-os-kernel"}
            src = tmp / "solution.py"
            src.write_text(source_code, encoding="utf-8")
            run_cmd = [py, str(src)]

        elif lang in ("cpp", "c++"):
            cxx = shutil.which("g++") or shutil.which("clang++")
            if not cxx:
                return {"status": "unavailable", "stdout": "", "stderr": "g++/clang++ not found on PATH", "exit_code": 1, "runtime_ms": 0, "engine": "local-os-kernel"}
            src = tmp / "main.cpp"
            exe = tmp / ("main.exe" if os.name == "nt" else "main")
            src.write_text(source_code, encoding="utf-8")
            compile_cmd = [cxx, "-std=c++20", "-O2", str(src), "-o", str(exe)]
            run_cmd = [str(exe)]

        elif lang == "c":
            cc = shutil.which("gcc") or shutil.which("clang")
            if not cc:
                return {"status": "unavailable", "stdout": "", "stderr": "gcc/clang not found on PATH", "exit_code": 1, "runtime_ms": 0, "engine": "local-os-kernel"}
            src = tmp / "main.c"
            exe = tmp / ("main.exe" if os.name == "nt" else "main")
            src.write_text(source_code, encoding="utf-8")
            compile_cmd = [cc, "-std=c17", "-O2", str(src), "-o", str(exe)]
            run_cmd = [str(exe)]

        elif lang == "rust":
            rustc = shutil.which("rustc")
            if not rustc:
                return {"status": "unavailable", "stdout": "", "stderr": "rustc not found on PATH", "exit_code": 1, "runtime_ms": 0, "engine": "local-os-kernel"}
            src = tmp / "main.rs"
            exe = tmp / ("main.exe" if os.name == "nt" else "main")
            src.write_text(source_code, encoding="utf-8")
            compile_cmd = [rustc, "-O", str(src), "-o", str(exe)]
            run_cmd = [str(exe)]

        elif lang == "java":
            javac = shutil.which("javac")
            java = shutil.which("java")
            if not (javac and java):
                return {"status": "unavailable", "stdout": "", "stderr": "javac/java not found on PATH", "exit_code": 1, "runtime_ms": 0, "engine": "local-os-kernel"}
            src = tmp / "Main.java"
            src.write_text(source_code, encoding="utf-8")
            compile_cmd = [javac, str(src)]
            run_cmd = [java, "-cp", str(tmp), "Main"]

        elif lang == "javascript":
            node = shutil.which("node")
            if not node:
                return {"status": "unavailable", "stdout": "", "stderr": "node not found on PATH", "exit_code": 1, "runtime_ms": 0, "engine": "local-os-kernel"}
            src = tmp / "main.js"
            src.write_text(source_code, encoding="utf-8")
            run_cmd = [node, str(src)]

        elif lang == "go":
            go = shutil.which("go")
            if not go:
                return {"status": "unavailable", "stdout": "", "stderr": "go not found on PATH", "exit_code": 1, "runtime_ms": 0, "engine": "local-os-kernel"}
            src = tmp / "main.go"
            src.write_text(source_code, encoding="utf-8")
            run_cmd = [go, "run", str(src)]

        elif lang == "gdscript":
            godot = shutil.which("godot4") or shutil.which("godot")
            if not godot:
                return {"status": "unavailable", "stdout": "", "stderr": "godot4/godot not found on PATH", "exit_code": 1, "runtime_ms": 0, "engine": "local-os-kernel"}
            src = tmp / "main.gd"
            script = source_code if "extends SceneTree" in source_code else f"extends SceneTree\n{source_code}\nfunc _init():\n\tquit()\n"
            src.write_text(script, encoding="utf-8")
            run_cmd = [godot, "--headless", "--script", str(src)]

        else:
            return {"status": "error", "stdout": "", "stderr": f"Unsupported local runner language: {lang}", "exit_code": 1, "runtime_ms": 0, "engine": "local-os-kernel"}

        try:
            if compile_cmd:
                comp = subprocess.run(
                    compile_cmd,
                    cwd=str(tmp),
                    capture_output=True,
                    text=True,
                    timeout=TIMEOUT_SEC,
                    shell=False,
                )
                if comp.returncode != 0:
                    ms = int((time.perf_counter() - start) * 1000)
                    return {
                        "status": "compilation_error",
                        "stdout": _truncate(comp.stdout),
                        "stderr": _truncate(comp.stderr),
                        "exit_code": comp.returncode,
                        "runtime_ms": ms,
                        "engine": "local-os-kernel",
                    }

            proc = subprocess.run(
                run_cmd,
                cwd=str(tmp),
                input=stdin_text,
                capture_output=True,
                text=True,
                timeout=TIMEOUT_SEC,
                shell=False,
            )
            ms = int((time.perf_counter() - start) * 1000)
            return {
                "status": "success" if proc.returncode == 0 else "runtime_error",
                "stdout": _truncate(proc.stdout),
                "stderr": _truncate(proc.stderr),
                "exit_code": proc.returncode,
                "runtime_ms": ms,
                "engine": "local-os-kernel",
            }
        except subprocess.TimeoutExpired:
            ms = int((time.perf_counter() - start) * 1000)
            return {
                "status": "timeout",
                "stdout": "",
                "stderr": f"Execution exceeded {TIMEOUT_SEC}s OS kernel limit.",
                "exit_code": 124,
                "runtime_ms": ms,
                "engine": "local-os-kernel",
            }


class RunnerHandler(BaseHTTPRequestHandler):
    def _cors_headers(self) -> None:
        origin = self.headers.get("Origin", "")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-DIA-Runner-Token")

    def _send_json(self, status: int, payload: Dict[str, object]) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self._cors_headers()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self._cors_headers()
        self.end_headers()

    def do_GET(self) -> None:
        if self.path == "/health":
            self._send_json(200, {"ok": True, "engine": "local-os-kernel", "toolchains": detect_toolchains()})
            return
        self._send_json(404, {"error": "Not found"})

    def do_POST(self) -> None:
        if self.path != "/run":
            self._send_json(404, {"error": "Not found"})
            return

        token = self.headers.get("X-DIA-Runner-Token", "")
        if not secrets.compare_digest(token, SESSION_TOKEN):
            self._send_json(401, {"error": "Invalid X-DIA-Runner-Token"})
            return

        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0 or length > 131072:
            self._send_json(400, {"error": "Invalid payload size"})
            return

        try:
            data = json.loads(self.rfile.read(length).decode("utf-8"))
        except Exception:
            self._send_json(400, {"error": "Invalid JSON"})
            return

        result = run_in_temp_dir(
            language=str(data.get("language", "python")),
            source_code=str(data.get("source_code", "")),
            stdin_text=str(data.get("stdin", "")),
        )
        self._send_json(200, result)

    def log_message(self, format: str, *args) -> None:
        # Keep stdout clean after banner
        return


def main() -> None:
    server = ThreadingHTTPServer((HOST, PORT), RunnerHandler)
    toolchains = [k for k, v in detect_toolchains().items() if v]
    print("=" * 64)
    print("DIA Local OS Kernel Companion Runner is LIVE")
    print(f"Endpoint     : http://{HOST}:{PORT}")
    print(f"Toolchains   : {', '.join(toolchains) if toolchains else 'none detected'}")
    print(f"Pairing Token: {SESSION_TOKEN}")
    print("Paste this Pairing Token into DIA Code Editor -> Local Kernel Runner.")
    print("=" * 64)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down DIA Local OS Kernel Runner.")
        server.server_close()


if __name__ == "__main__":
    main()
