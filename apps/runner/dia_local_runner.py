#!/usr/bin/env python3
"""DIA Local OS Kernel Companion Runner (User-Device Runtime Bridge v4.1).

Supports TWO zero-copy ways to run code natively on the user's own CPU / OS kernel:
  1. 1-Click Custom URI Protocol (`dia-kernel://pair?token=...&origin=...`) +
     127.0.0.1:47821 HTTP loopback with Chrome Private Network Access (PNA) headers.
  2. Chrome/Edge Native Messaging (`--native-host`, `com.dia.kernel`) over binary-framed
     stdin/stdout pipes with zero open TCP ports.

Stdlib-only Python 3.8+ (zero external pip dependencies required for end users).

Usage:
    python dia_local_runner.py --install [--extension-id <32-char-id>]
    python dia_local_runner.py --uninstall
    python dia_local_runner.py --serve [--token <token>]
    python dia_local_runner.py --uri "dia-kernel://pair?token=...&origin=..."
    python dia_local_runner.py --native-host
"""

import argparse
import json
import os
import plistlib
import re
import secrets
import shutil
import stat
import struct
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

VERSION = "4.3.0"
NATIVE_HOST_NAME = "com.dia.kernel"
HOST = "127.0.0.1"
DEFAULT_PORT = int(os.getenv("DIA_RUNNER_PORT", "47821"))
DEFAULT_TUNNEL_PORT = int(os.getenv("DIA_TUNNEL_PORT", "47822"))
TIMEOUT_SEC = 10
MAX_BYTES = 65536
TUNNEL_MAX_BODY_BYTES = 131072
MAX_NATIVE_MSG_BYTES = 1024 * 1024

ALLOWED_ORIGINS = {
    "http://localhost:3001",
    "http://localhost:3000",
    "http://127.0.0.1:3001",
    "http://127.0.0.1:3000",
    "https://dia-three-gray.vercel.app",
}

import urllib.error
import urllib.request

LOCAL_LLM_BACKENDS = {
    "ollama": "http://127.0.0.1:11434",
    "lmstudio": "http://127.0.0.1:1234",
}
LLM_PROMPT_MAX_BYTES = 65536
LLM_TIMEOUT_SEC = 120


def _http_json_request(
    url: str,
    payload: Optional[Dict[str, Any]] = None,
    timeout: float = 1.5,
) -> Dict[str, Any]:
    """Perform a loopback HTTP JSON GET/POST using stdlib urllib."""
    data_bytes = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {"Content-Type": "application/json"} if payload is not None else {}
    req = urllib.request.Request(
        url,
        data=data_bytes,
        headers=headers,
        method="POST" if payload is not None else "GET",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8", errors="replace")
        return json.loads(raw) if raw else {}


def detect_local_llms(timeout: float = 1.5) -> Dict[str, Dict[str, Any]]:
    """Detect locally running Ollama (11434) and LM Studio (1234) servers on loopback only."""
    result: Dict[str, Dict[str, Any]] = {
        "ollama": {"available": False, "models": []},
        "lmstudio": {"available": False, "models": []},
    }
    try:
        tags = _http_json_request(f"{LOCAL_LLM_BACKENDS['ollama']}/api/tags", timeout=timeout)
        models = [
            str(m.get("name"))
            for m in (tags.get("models") or [])
            if isinstance(m, dict) and m.get("name")
        ]
        result["ollama"] = {"available": True, "models": models}
    except Exception:
        pass

    try:
        lm_data = _http_json_request(f"{LOCAL_LLM_BACKENDS['lmstudio']}/v1/models", timeout=timeout)
        models = [
            str(m.get("id"))
            for m in (lm_data.get("data") or [])
            if isinstance(m, dict) and m.get("id")
        ]
        result["lmstudio"] = {"available": True, "models": models}
    except Exception:
        pass

    return result


def generate_local_llm(
    backend: str,
    model: str,
    prompt: str,
    system: str = "",
    temperature: float = 0.2,
    json_mode: bool = True,
    timeout: float = LLM_TIMEOUT_SEC,
) -> Dict[str, Any]:
    """Forward an AI generation request strictly to a loopback Ollama or LM Studio runtime."""
    backend_key = (backend or "").strip().lower()
    if backend_key not in LOCAL_LLM_BACKENDS:
        raise ValueError("Unsupported backend. Must be 'ollama' or 'lmstudio'.")

    model_name = (model or "").strip()
    if not model_name:
        raise ValueError("Model name is required.")

    prompt_text = str(prompt or "")
    if not prompt_text.strip():
        raise ValueError("Prompt cannot be empty.")
    if len(prompt_text.encode("utf-8")) > LLM_PROMPT_MAX_BYTES:
        raise ValueError("Prompt exceeds 64KB limit.")

    base_url = LOCAL_LLM_BACKENDS[backend_key]

    try:
        if backend_key == "ollama":
            full_prompt = f"{system.strip()}\n\n{prompt_text}" if system and system.strip() else prompt_text
            body: Dict[str, Any] = {
                "model": model_name,
                "prompt": full_prompt,
                "stream": False,
                "options": {"temperature": float(temperature)},
            }
            if json_mode:
                body["format"] = "json"
            res = _http_json_request(f"{base_url}/api/generate", payload=body, timeout=timeout)
            content = str(res.get("response") or "")
            if not content:
                raise RuntimeError("Ollama returned an empty response.")
            return {
                "ok": True,
                "backend": "ollama",
                "model": model_name,
                "content": content,
                "input_tokens": int(res.get("prompt_eval_count") or 0),
                "output_tokens": int(res.get("eval_count") or 0),
            }

        messages: List[Dict[str, str]] = []
        if system and system.strip():
            messages.append({"role": "system", "content": system.strip()})
        messages.append({"role": "user", "content": prompt_text})
        res = _http_json_request(
            f"{base_url}/v1/chat/completions",
            payload={
                "model": model_name,
                "messages": messages,
                "temperature": float(temperature),
                "stream": False,
            },
            timeout=timeout,
        )
        choices = res.get("choices") or []
        content = ""
        if choices and isinstance(choices[0], dict):
            content = str((choices[0].get("message") or {}).get("content") or "")
        if not content:
            raise RuntimeError("LM Studio returned an empty response.")
        usage = res.get("usage") or {}
        return {
            "ok": True,
            "backend": "lmstudio",
            "model": model_name,
            "content": content,
            "input_tokens": int(usage.get("prompt_tokens") or 0),
            "output_tokens": int(usage.get("completion_tokens") or 0),
        }
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f"Local {backend_key} HTTP {exc.code}") from exc
    except urllib.error.URLError as exc:
        raise RuntimeError(f"Local {backend_key} unreachable on loopback: {exc.reason}") from exc

TOKEN_RE = re.compile(r"^[A-Za-z0-9_-]{16,128}$")
EXT_ID_RE = re.compile(r"^[a-p]{32}$")

_TOKEN_LOCK = threading.Lock()
_env_tok = os.getenv("DIA_RUNNER_TOKEN", "").strip()
SESSION_TOKEN: str = _env_tok if TOKEN_RE.match(_env_tok) else secrets.token_urlsafe(24)
CONTROL_SECRET: str = secrets.token_urlsafe(24)


def get_session_token() -> str:
    with _TOKEN_LOCK:
        return SESSION_TOKEN


def set_session_token(new_token: str) -> None:
    if not TOKEN_RE.match(new_token):
        raise ValueError("Invalid pairing token format")
    with _TOKEN_LOCK:
        global SESSION_TOKEN
        SESSION_TOKEN = new_token


def _state_dir() -> Path:
    return Path.home() / ".dia-kernel"


def _session_file_path() -> Path:
    return _state_dir() / "session.json"


def _write_session_state(port: int, control_secret: str) -> None:
    sdir = _state_dir()
    sdir.mkdir(parents=True, exist_ok=True)
    if os.name != "nt":
        try:
            os.chmod(sdir, 0o700)
        except OSError:
            pass
    spath = _session_file_path()
    payload = json.dumps({"pid": os.getpid(), "port": port, "control_secret": control_secret})
    spath.write_text(payload, encoding="utf-8")
    if os.name != "nt":
        try:
            os.chmod(spath, 0o600)
        except OSError:
            pass


def _read_session_state() -> Optional[Dict[str, Any]]:
    spath = _session_file_path()
    if not spath.exists():
        return None
    try:
        data = json.loads(spath.read_text(encoding="utf-8"))
        if isinstance(data, dict):
            return data
    except Exception:
        return None
    return None


def _clear_session_state() -> None:
    try:
        spath = _session_file_path()
        if spath.exists():
            spath.unlink()
    except OSError:
        pass


def _is_windows_store_stub(path_str: Optional[str]) -> bool:
    if not path_str or os.name != "nt":
        return False
    return "windowsapps" in path_str.lower()


def _find_real_python() -> Optional[str]:
    """Return a working Python 3 executable, skipping Windows Store alias stubs."""
    for candidate in (shutil.which("python3"), shutil.which("python"), sys.executable):
        if candidate and not _is_windows_store_stub(candidate):
            return candidate
    return sys.executable if sys.executable else None


def detect_toolchains() -> Dict[str, bool]:
    """Detect available local compilers/interpreters on the user's OS PATH."""
    return {
        "python": bool(_find_real_python()),
        "cpp": bool(shutil.which("g++") or shutil.which("clang++")),
        "c": bool(shutil.which("gcc") or shutil.which("clang")),
        "rust": bool(shutil.which("rustc")),
        "java": bool(shutil.which("javac") and shutil.which("java")),
        "javascript": bool(shutil.which("node")),
        "typescript": bool(shutil.which("node") or shutil.which("npx")),
        "gdscript": bool(shutil.which("godot") or shutil.which("godot4")),
        "go": bool(shutil.which("go")),
    }


def _truncate(text: str, limit: int = MAX_BYTES) -> str:
    if len(text) <= limit:
        return text
    return text[:limit] + "\n... [output truncated at 64KB]"


def run_in_temp_dir(language: str, source_code: str, stdin_text: str) -> Dict[str, Any]:
    """Compile (if needed) and execute source_code in a throwaway directory via host kernel."""
    if len(source_code.encode("utf-8")) > MAX_BYTES:
        return {
            "status": "error",
            "stdout": "",
            "stderr": "Source code exceeds 64KB limit.",
            "exit_code": 1,
            "runtime_ms": 0,
            "engine": "local-os-kernel",
        }

    lang = language.lower().strip()
    start = time.perf_counter()

    with tempfile.TemporaryDirectory(prefix="dia_kernel_") as tmpdir:
        tmp = Path(tmpdir)
        compile_cmd: Optional[List[str]] = None
        run_cmd: Optional[List[str]] = None

        if lang == "python":
            py = _find_real_python()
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

        elif lang == "typescript":
            node = shutil.which("node")
            tsx = shutil.which("tsx")
            src = tmp / "main.ts"
            src.write_text(source_code, encoding="utf-8")
            if tsx:
                run_cmd = [tsx, str(src)]
            elif node:
                # Probe Node native type-stripping (Node 22.6+); fall back cleanly if unsupported
                probe = subprocess.run(
                    [node, "--experimental-strip-types", "-e", "const x: number = 1;"],
                    capture_output=True,
                    text=True,
                    timeout=3,
                    shell=False,
                )
                if probe.returncode == 0:
                    run_cmd = [node, "--experimental-strip-types", str(src)]
                else:
                    return {
                        "status": "unavailable",
                        "stdout": "",
                        "stderr": "Node < 22.6 or tsx not installed; using browser TS worker.",
                        "exit_code": 1,
                        "runtime_ms": 0,
                        "engine": "local-os-kernel",
                    }
            else:
                return {
                    "status": "unavailable",
                    "stdout": "",
                    "stderr": "node/tsx not found on PATH",
                    "exit_code": 1,
                    "runtime_ms": 0,
                    "engine": "local-os-kernel",
                }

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
            script = (
                source_code
                if "extends SceneTree" in source_code
                else f"extends SceneTree\n{source_code}\nfunc _init():\n\tquit()\n"
            )
            src.write_text(script, encoding="utf-8")
            run_cmd = [godot, "--headless", "--script", str(src)]

        else:
            return {
                "status": "error",
                "stdout": "",
                "stderr": f"Unsupported local runner language: {lang}",
                "exit_code": 1,
                "runtime_ms": 0,
                "engine": "local-os-kernel",
            }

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
    """Loopback HTTP bridge with Chrome Private Network Access (PNA) support."""

    def _cors_headers(self) -> None:
        origin = self.headers.get("Origin", "")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header(
            "Access-Control-Allow-Headers",
            "Content-Type, X-DIA-Runner-Token, Access-Control-Request-Private-Network",
        )
        # Required by Chromium Private Network Access when public HTTPS talks to 127.0.0.1
        self.send_header("Access-Control-Allow-Private-Network", "true")

    def _send_json(self, status: int, payload: Dict[str, Any]) -> None:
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
        path = urllib.parse.urlparse(self.path).path
        if path == "/health":
            token = self.headers.get("X-DIA-Runner-Token", "")
            active_token = get_session_token()
            paired = bool(token) and secrets.compare_digest(token, active_token)
            self._send_json(
                200,
                {
                    "ok": True,
                    "engine": "local-os-kernel",
                    "version": VERSION,
                    "paired": paired,
                    "toolchains": detect_toolchains(),
                    "local_llms": detect_local_llms(),
                },
            )
            return
        if path == "/llm/models":
            token = self.headers.get("X-DIA-Runner-Token", "")
            active_token = get_session_token()
            if not secrets.compare_digest(token, active_token):
                self._send_json(401, {"error": "Invalid X-DIA-Runner-Token"})
                return
            self._send_json(200, {"ok": True, "backends": detect_local_llms()})
            return
        self._send_json(404, {"error": "Not found"})

    def _drain_bounded_body(self, max_drain: int = 131072) -> bytes:
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return b""
        if length <= 0 or length > max_drain:
            return b""
        return self.rfile.read(length)

    def do_POST(self) -> None:
        path = urllib.parse.urlparse(self.path).path

        if path == "/internal/rotate-token":
            raw_body = self._drain_bounded_body(4096)
            secret = self.headers.get("X-DIA-Control-Secret", "")
            if not secrets.compare_digest(secret, CONTROL_SECRET):
                self._send_json(403, {"error": "Invalid control secret"})
                return
            if not raw_body:
                self._send_json(400, {"error": "Invalid payload size"})
                return
            try:
                data = json.loads(raw_body.decode("utf-8"))
                new_token = str(data.get("token", ""))
                set_session_token(new_token)
            except Exception as exc:
                self._send_json(400, {"error": str(exc)})
                return
            self._send_json(200, {"ok": True, "rotated": True})
            return

        if path == "/shutdown":
            self._drain_bounded_body(4096)
            token = self.headers.get("X-DIA-Runner-Token", "")
            active_token = get_session_token()
            if not secrets.compare_digest(token, active_token):
                self._send_json(401, {"error": "Invalid X-DIA-Runner-Token"})
                return
            _clear_session_state()
            self._send_json(200, {"ok": True, "shutdown": True})
            threading.Thread(target=self.server.shutdown, daemon=True).start()
            return

        if path == "/llm/generate":
            raw_body = self._drain_bounded_body(LLM_PROMPT_MAX_BYTES + 16384)
            token = self.headers.get("X-DIA-Runner-Token", "")
            active_token = get_session_token()
            if not secrets.compare_digest(token, active_token):
                self._send_json(401, {"error": "Invalid X-DIA-Runner-Token"})
                return
            if not raw_body:
                self._send_json(400, {"error": "Invalid payload size"})
                return
            try:
                data = json.loads(raw_body.decode("utf-8"))
            except Exception:
                self._send_json(400, {"error": "Invalid JSON"})
                return
            try:
                result = generate_local_llm(
                    backend=str(data.get("backend", "ollama")),
                    model=str(data.get("model", "")),
                    prompt=str(data.get("prompt", "")),
                    system=str(data.get("system", "")),
                    temperature=float(data.get("temperature", 0.2)),
                    json_mode=bool(data.get("json_mode", True)),
                )
                self._send_json(200, result)
            except ValueError as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
            except RuntimeError as exc:
                self._send_json(502, {"ok": False, "error": str(exc)})
            return

        if path != "/run":
            self._drain_bounded_body(4096)
            self._send_json(404, {"error": "Not found"})
            return

        raw_body = self._drain_bounded_body(131072)
        token = self.headers.get("X-DIA-Runner-Token", "")
        active_token = get_session_token()
        if not secrets.compare_digest(token, active_token):
            self._send_json(401, {"error": "Invalid X-DIA-Runner-Token"})
            return

        if not raw_body:
            self._send_json(400, {"error": "Invalid payload size"})
            return

        try:
            data = json.loads(raw_body.decode("utf-8"))
        except Exception:
            self._send_json(400, {"error": "Invalid JSON"})
            return

        result = run_in_temp_dir(
            language=str(data.get("language", "python")),
            source_code=str(data.get("source_code", "")),
            stdin_text=str(data.get("stdin", "")),
        )
        self._send_json(200, result)

    def log_message(self, format: str, *args: Any) -> None:
        return


def parse_dia_kernel_uri(uri: str) -> Tuple[str, str]:
    """Validate and extract (token, origin) from `dia-kernel://pair?token=...&origin=...`."""
    parsed = urllib.parse.urlparse(uri.strip())
    if parsed.scheme != "dia-kernel":
        raise ValueError(f"Unsupported URI scheme: {parsed.scheme!r}")
    if parsed.netloc not in ("pair", "connect", "start"):
        raise ValueError(f"Unsupported URI host action: {parsed.netloc!r}")

    qs = urllib.parse.parse_qs(parsed.query, keep_blank_values=False)
    token = (qs.get("token") or [""])[0].strip()
    origin = (qs.get("origin") or [""])[0].strip()

    if origin not in ALLOWED_ORIGINS:
        raise ValueError(f"Untrusted origin in URI: {origin!r}")
    if not TOKEN_RE.match(token):
        raise ValueError("Invalid or weak pairing token in URI")
    return token, origin


def _try_rotate_existing_daemon(port: int, new_token: str) -> bool:
    state = _read_session_state()
    if not state:
        return False
    secret = str(state.get("control_secret", ""))
    target_port = int(state.get("port") or port)
    if not secret:
        return False

    body = json.dumps({"token": new_token}).encode("utf-8")
    req = urllib.request.Request(
        f"http://{HOST}:{target_port}/internal/rotate-token",
        data=body,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "X-DIA-Control-Secret": secret,
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=2.0) as resp:
            if resp.status == 200:
                return True
    except Exception:
        return False
    return False


def serve_http(port: int = DEFAULT_PORT, token: Optional[str] = None, quiet: bool = False) -> None:
    if token:
        set_session_token(token)

    server = ThreadingHTTPServer((HOST, port), RunnerHandler)
    actual_port = server.server_address[1]
    _write_session_state(actual_port, CONTROL_SECRET)

    if not quiet:
        toolchains = [k for k, v in detect_toolchains().items() if v]
        print("=" * 64)
        print(f"DIA Local OS Kernel Companion Runner v{VERSION} is LIVE")
        print(f"Endpoint     : http://{HOST}:{actual_port}")
        print(f"Toolchains   : {', '.join(toolchains) if toolchains else 'none detected'}")
        print(f"Pairing Token: {get_session_token()}")
        print("Ready for 1-Click Connect or manual Pairing Token entry.")
        print("=" * 64)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        if not quiet:
            print("\nShutting down DIA Local OS Kernel Runner.")
        server.server_close()


def handle_uri_launch(uri: str, port: int = DEFAULT_PORT) -> int:
    """Handle OS custom protocol activation `dia-kernel://pair?token=...&origin=...`."""
    token, _origin = parse_dia_kernel_uri(uri)
    if _try_rotate_existing_daemon(port, token):
        return 0
    serve_http(port=port, token=token, quiet=True)
    return 0


# ---------------------------------------------------------------------------
# Chrome / Edge Native Messaging Host (Binary Length-Prefixed Stdio Pipe)
# ---------------------------------------------------------------------------


def read_native_message(stream: Any) -> Optional[Dict[str, Any]]:
    raw_len = stream.read(4)
    if not raw_len or len(raw_len) < 4:
        return None
    msg_len = struct.unpack("<I", raw_len)[0]
    if msg_len == 0 or msg_len > MAX_NATIVE_MSG_BYTES:
        raise ValueError(f"Invalid native message length: {msg_len}")
    raw_body = stream.read(msg_len)
    if len(raw_body) != msg_len:
        raise ValueError("Truncated native message frame")
    data = json.loads(raw_body.decode("utf-8"))
    if not isinstance(data, dict):
        raise ValueError("Native message payload must be a JSON object")
    return data


def write_native_message(stream: Any, payload: Dict[str, Any]) -> None:
    encoded = json.dumps(payload).encode("utf-8")
    stream.write(struct.pack("<I", len(encoded)))
    stream.write(encoded)
    stream.flush()


def handle_native_message(msg: Dict[str, Any]) -> Dict[str, Any]:
    msg_type = str(msg.get("type", "")).lower().strip()
    if msg_type == "health":
        return {
            "ok": True,
            "engine": "native-messaging-kernel",
            "version": VERSION,
            "toolchains": detect_toolchains(),
        }
    if msg_type == "run":
        res = run_in_temp_dir(
            language=str(msg.get("language", "python")),
            source_code=str(msg.get("source_code", "")),
            stdin_text=str(msg.get("stdin", "")),
        )
        res["engine"] = "Native OS Kernel (Extension Pipe)"
        res["ok"] = True
        return res
    return {"ok": False, "error": f"Unsupported native message type: {msg_type}"}


def run_native_host_loop() -> int:
    in_stream = sys.stdin.buffer
    out_stream = sys.stdout.buffer
    while True:
        try:
            msg = read_native_message(in_stream)
        except Exception as exc:
            write_native_message(out_stream, {"ok": False, "error": str(exc)})
            return 1
        if msg is None:
            return 0
        resp = handle_native_message(msg)
        write_native_message(out_stream, resp)


# ---------------------------------------------------------------------------
# Cross-Platform 1-Time Installer (`--install` / `--uninstall`)
# ---------------------------------------------------------------------------


def _install_dir() -> Path:
    if os.name == "nt":
        base = Path(os.getenv("LOCALAPPDATA") or (Path.home() / "AppData" / "Local"))
        return base / "DIAKernel"
    return Path.home() / ".local" / "share" / "dia-kernel"


def _copy_self_to_install_dir(dest_dir: Path) -> Path:
    dest_dir.mkdir(parents=True, exist_ok=True)
    target = dest_dir / "dia_local_runner.py"
    current = Path(__file__).resolve()
    if current != target.resolve():
        shutil.copy2(current, target)
    return target


def _native_manifest_payload(wrapper_path: Path, extension_id: Optional[str]) -> Dict[str, Any]:
    origins: List[str] = []
    if extension_id:
        origins.append(f"chrome-extension://{extension_id}/")
    return {
        "name": NATIVE_HOST_NAME,
        "description": "DIA Local OS Kernel Native Messaging Host",
        "path": str(wrapper_path),
        "type": "stdio",
        "allowed_origins": origins,
    }


def _install_windows(runner_path: Path, install_dir: Path, extension_id: Optional[str]) -> Dict[str, str]:
    import winreg

    py_exe = Path(sys.executable)
    pyw_candidate = py_exe.with_name("pythonw.exe")
    uri_python = pyw_candidate if pyw_candidate.exists() else py_exe

    # Native messaging wrapper MUST use console python.exe for stdio binary framing
    native_cmd = install_dir / "dia-kernel-native.cmd"
    native_cmd.write_text(f'@echo off\r\n"{py_exe}" -u "{runner_path}" --native-host\r\n', encoding="utf-8")

    # Register HKCU\Software\Classes\dia-kernel (no administrator rights needed)
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, r"Software\Classes\dia-kernel") as key:
        winreg.SetValueEx(key, "", 0, winreg.REG_SZ, "URL:DIA Local Kernel Protocol")
        winreg.SetValueEx(key, "URL Protocol", 0, winreg.REG_SZ, "")
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, r"Software\Classes\dia-kernel\shell\open\command") as cmd_key:
        winreg.SetValueEx(
            cmd_key,
            "",
            0,
            winreg.REG_SZ,
            f'"{uri_python}" "{runner_path}" --uri "%1"',
        )

    info: Dict[str, str] = {"uri_scheme": "HKCU\\Software\\Classes\\dia-kernel"}

    if extension_id:
        manifest_path = install_dir / f"{NATIVE_HOST_NAME}.json"
        manifest_path.write_text(
            json.dumps(_native_manifest_payload(native_cmd, extension_id), indent=2),
            encoding="utf-8",
        )
        for subkey in (
            rf"Software\Google\Chrome\NativeMessagingHosts\{NATIVE_HOST_NAME}",
            rf"Software\Microsoft\Edge\NativeMessagingHosts\{NATIVE_HOST_NAME}",
        ):
            with winreg.CreateKey(winreg.HKEY_CURRENT_USER, subkey) as nk:
                winreg.SetValueEx(nk, "", 0, winreg.REG_SZ, str(manifest_path))
        info["native_manifest"] = str(manifest_path)

    return info


def _uninstall_windows(install_dir: Path) -> None:
    import winreg

    for subkey in (
        r"Software\Classes\dia-kernel\shell\open\command",
        r"Software\Classes\dia-kernel\shell\open",
        r"Software\Classes\dia-kernel\shell",
        r"Software\Classes\dia-kernel",
        rf"Software\Google\Chrome\NativeMessagingHosts\{NATIVE_HOST_NAME}",
        rf"Software\Microsoft\Edge\NativeMessagingHosts\{NATIVE_HOST_NAME}",
    ):
        try:
            winreg.DeleteKey(winreg.HKEY_CURRENT_USER, subkey)
        except FileNotFoundError:
            pass
    manifest_path = install_dir / f"{NATIVE_HOST_NAME}.json"
    if manifest_path.exists():
        manifest_path.unlink()


def _write_posix_native_wrapper(install_dir: Path, runner_path: Path) -> Path:
    wrapper = install_dir / "dia-kernel-native.sh"
    wrapper.write_text(
        f'#!/bin/sh\nexec "{sys.executable}" -u "{runner_path}" --native-host\n',
        encoding="utf-8",
    )
    wrapper.chmod(wrapper.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
    return wrapper


def _install_macos(runner_path: Path, install_dir: Path, extension_id: Optional[str]) -> Dict[str, str]:
    app_dir = Path.home() / "Applications" / "DIAKernel.app"
    contents = app_dir / "Contents"
    macos_dir = contents / "MacOS"
    macos_dir.mkdir(parents=True, exist_ok=True)

    launcher = macos_dir / "DIAKernel"
    launcher.write_text(
        f'#!/bin/sh\nexec "{sys.executable}" "{runner_path}" --uri "$1"\n',
        encoding="utf-8",
    )
    launcher.chmod(0o755)

    plist_data = {
        "CFBundleName": "DIAKernel",
        "CFBundleIdentifier": NATIVE_HOST_NAME,
        "CFBundleVersion": VERSION,
        "CFBundleExecutable": "DIAKernel",
        "LSBackgroundOnly": True,
        "CFBundleURLTypes": [
            {
                "CFBundleURLName": "DIA Local Kernel URL",
                "CFBundleURLSchemes": ["dia-kernel"],
            }
        ],
    }
    with open(contents / "Info.plist", "wb") as pf:
        plistlib.dump(plist_data, pf)

    lsregister = "/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister"
    if os.path.exists(lsregister):
        subprocess.run([lsregister, "-f", str(app_dir)], capture_output=True)

    info: Dict[str, str] = {"uri_scheme": str(app_dir)}
    if extension_id:
        wrapper = _write_posix_native_wrapper(install_dir, runner_path)
        payload = json.dumps(_native_manifest_payload(wrapper, extension_id), indent=2)
        for nm_dir in (
            Path.home() / "Library" / "Application Support" / "Google" / "Chrome" / "NativeMessagingHosts",
            Path.home() / "Library" / "Application Support" / "Microsoft Edge" / "NativeMessagingHosts",
            Path.home() / "Library" / "Application Support" / "BraveSoftware" / "Brave-Browser" / "NativeMessagingHosts",
        ):
            nm_dir.mkdir(parents=True, exist_ok=True)
            (nm_dir / f"{NATIVE_HOST_NAME}.json").write_text(payload, encoding="utf-8")
        info["native_manifest"] = NATIVE_HOST_NAME
    return info


def _install_linux(runner_path: Path, install_dir: Path, extension_id: Optional[str]) -> Dict[str, str]:
    apps_dir = Path.home() / ".local" / "share" / "applications"
    apps_dir.mkdir(parents=True, exist_ok=True)
    desktop_file = apps_dir / "dia-kernel.desktop"
    desktop_file.write_text(
        "\n".join(
            [
                "[Desktop Entry]",
                "Name=DIA Local Kernel Bridge",
                f'Exec="{sys.executable}" "{runner_path}" --uri %u',
                "Type=Application",
                "Terminal=false",
                "NoDisplay=true",
                "MimeType=x-scheme-handler/dia-kernel;",
                "",
            ]
        ),
        encoding="utf-8",
    )
    if shutil.which("xdg-mime"):
        subprocess.run(
            ["xdg-mime", "default", "dia-kernel.desktop", "x-scheme-handler/dia-kernel"],
            capture_output=True,
        )

    info: Dict[str, str] = {"uri_scheme": str(desktop_file)}
    if extension_id:
        wrapper = _write_posix_native_wrapper(install_dir, runner_path)
        payload = json.dumps(_native_manifest_payload(wrapper, extension_id), indent=2)
        for nm_dir in (
            Path.home() / ".config" / "google-chrome" / "NativeMessagingHosts",
            Path.home() / ".config" / "chromium" / "NativeMessagingHosts",
            Path.home() / ".config" / "microsoft-edge" / "NativeMessagingHosts",
            Path.home() / ".config" / "BraveSoftware" / "Brave-Browser" / "NativeMessagingHosts",
        ):
            nm_dir.mkdir(parents=True, exist_ok=True)
            (nm_dir / f"{NATIVE_HOST_NAME}.json").write_text(payload, encoding="utf-8")
        info["native_manifest"] = NATIVE_HOST_NAME
    return info


def run_install(extension_id: Optional[str]) -> int:
    if extension_id and not EXT_ID_RE.match(extension_id):
        print(f"Error: invalid Chrome extension ID {extension_id!r} (expected 32 chars a-p).", file=sys.stderr)
        return 1

    install_dir = _install_dir()
    runner_path = _copy_self_to_install_dir(install_dir)

    if os.name == "nt":
        info = _install_windows(runner_path, install_dir, extension_id)
    elif sys.platform == "darwin":
        info = _install_macos(runner_path, install_dir, extension_id)
    else:
        info = _install_linux(runner_path, install_dir, extension_id)

    print("=" * 64)
    print(f"DIA Local OS Kernel v{VERSION} installed cleanly!")
    print(f"Runner Path  : {runner_path}")
    print(f"Protocol     : dia-kernel:// ({info.get('uri_scheme', 'registered')})")
    if extension_id:
        print(f"Native Host  : {NATIVE_HOST_NAME} -> extension {extension_id}")
    else:
        print("Native Host  : skipped (pass --extension-id to enable zero-port extension pipe)")
    print("Return to DIA in your browser and click 'Connect Kernel'!")
    print("=" * 64)
    return 0


def run_uninstall() -> int:
    install_dir = _install_dir()
    if os.name == "nt":
        _uninstall_windows(install_dir)
    elif sys.platform == "darwin":
        app_dir = Path.home() / "Applications" / "DIAKernel.app"
        if app_dir.exists():
            shutil.rmtree(app_dir, ignore_errors=True)
    else:
        desktop_file = Path.home() / ".local" / "share" / "applications" / "dia-kernel.desktop"
        if desktop_file.exists():
            desktop_file.unlink()
    print("DIA Local OS Kernel handler uninstalled.")
    return 0


def create_tunnel_proxy_handler(secret: str, backend: str = "ollama"):
    """Return a Bearer-authenticated HTTP handler strictly exposing /v1/models and /v1/chat/completions."""
    backend_key = (backend or "").strip().lower()
    if backend_key not in LOCAL_LLM_BACKENDS:
        raise ValueError("Unsupported backend. Must be 'ollama' or 'lmstudio'.")
    if not secret or len(secret.strip()) < 16:
        raise ValueError("Tunnel bearer secret must be at least 16 characters.")

    active_secret = secret.strip()
    base_url = LOCAL_LLM_BACKENDS[backend_key]

    class TunnelProxyHandler(BaseHTTPRequestHandler):
        def _send_json(self, status_code: int, payload: Dict[str, Any]) -> None:
            body = json.dumps(payload).encode("utf-8")
            self.send_response(status_code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def _drain_body(self, max_len: int) -> Optional[bytes]:
            try:
                length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                return None
            if length <= 0 or length > max_len:
                return None
            return self.rfile.read(length)

        def _check_bearer(self) -> bool:
            auth = (self.headers.get("Authorization") or "").strip()
            if not auth.lower().startswith("bearer "):
                return False
            token = auth[7:].strip()
            return bool(token) and secrets.compare_digest(token, active_secret)

        def do_GET(self) -> None:
            path = urllib.parse.urlparse(self.path).path
            if path == "/health":
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "engine": "dia-tunnel-proxy",
                        "version": VERSION,
                        "backend": backend_key,
                    },
                )
                return

            if path != "/v1/models":
                self._send_json(404, {"error": "Path not allowed on DIA tunnel proxy"})
                return

            if not self._check_bearer():
                self._send_json(401, {"error": "Invalid or missing Bearer token"})
                return

            try:
                data = _http_json_request(f"{base_url}/v1/models", timeout=10.0)
                self._send_json(200, data)
            except urllib.error.HTTPError as exc:
                self._send_json(502, {"error": f"Upstream {backend_key} HTTP {exc.code}"})
            except Exception as exc:
                self._send_json(502, {"error": f"Upstream {backend_key} unreachable: {exc}"})

        def do_POST(self) -> None:
            path = urllib.parse.urlparse(self.path).path
            if path != "/v1/chat/completions":
                self._drain_body(TUNNEL_MAX_BODY_BYTES)
                self._send_json(404, {"error": "Path not allowed on DIA tunnel proxy"})
                return

            if not self._check_bearer():
                self._drain_body(TUNNEL_MAX_BODY_BYTES)
                self._send_json(401, {"error": "Invalid or missing Bearer token"})
                return

            raw_body = self._drain_body(TUNNEL_MAX_BODY_BYTES)
            if not raw_body:
                self._send_json(400, {"error": "Invalid or oversized payload"})
                return

            try:
                payload = json.loads(raw_body.decode("utf-8"))
                if not isinstance(payload, dict):
                    raise ValueError("JSON object expected")
            except Exception:
                self._send_json(400, {"error": "Invalid JSON body"})
                return

            try:
                result = _http_json_request(
                    f"{base_url}/v1/chat/completions",
                    payload=payload,
                    timeout=LLM_TIMEOUT_SEC,
                )
                self._send_json(200, result)
            except urllib.error.HTTPError as exc:
                self._send_json(502, {"error": f"Upstream {backend_key} HTTP {exc.code}"})
            except Exception as exc:
                self._send_json(502, {"error": f"Upstream {backend_key} error: {exc}"})

        def log_message(self, format: str, *args: Any) -> None:
            return

    return TunnelProxyHandler


def serve_tunnel_proxy(
    port: int = DEFAULT_TUNNEL_PORT,
    backend: str = "ollama",
    secret: Optional[str] = None,
) -> None:
    """Start the loopback Bearer-authenticated proxy in front of Ollama/LM Studio for Cloudflare Tunnel."""
    active_secret = (secret or os.getenv("DIA_TUNNEL_SECRET", "")).strip() or secrets.token_urlsafe(32)
    handler_cls = create_tunnel_proxy_handler(secret=active_secret, backend=backend)
    server = ThreadingHTTPServer((HOST, port), handler_cls)

    print("=" * 68)
    print(f"DIA Secure Tunnel Auth Proxy v{VERSION} (Local GPU Bridge)")
    print(f"Listening       : http://{HOST}:{port}")
    print(f"Upstream Target : {backend} ({LOCAL_LLM_BACKENDS[backend.lower()]})")
    print(f"Bearer Secret   : {active_secret}")
    print("-" * 68)
    print("Next steps:")
    print(f"  1. In another terminal: cloudflared tunnel --url http://{HOST}:{port}")
    print("  2. In Render Env Vars:")
    print("       LOCAL_LLM_BASE_URL = https://<your-trycloudflare-url>/v1")
    print(f"       LOCAL_LLM_API_KEY  = {active_secret}")
    print("       LOCAL_LLM_MODEL    = qwen2.5-coder:7b")
    print("=" * 68)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nDIA Tunnel Proxy stopped.")
    finally:
        server.server_close()


def main() -> int:
    parser = argparse.ArgumentParser(description="DIA Local OS Kernel Companion Runner")
    parser.add_argument("--serve", action="store_true", help="Run loopback HTTP bridge explicitly")
    parser.add_argument("--token", default="", help="Initial pairing token for --serve")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT, help="Loopback TCP port (default: 47821)")
    parser.add_argument("--uri", default="", help="Handle dia-kernel:// custom URI invocation")
    parser.add_argument("--native-host", action="store_true", help="Run Chrome Native Messaging stdio pipe")
    parser.add_argument("--install", action="store_true", help="Register 1-click dia-kernel:// protocol & optional Chrome Native Host")
    parser.add_argument("--uninstall", action="store_true", help="Unregister 1-click dia-kernel:// protocol")
    parser.add_argument("--extension-id", default="", help="32-char Chromium extension ID for Native Messaging")
    parser.add_argument("--tunnel-proxy", action="store_true", help="Run Bearer-authenticated reverse proxy for Cloudflare Tunnel")
    parser.add_argument("--tunnel-port", type=int, default=DEFAULT_TUNNEL_PORT, help="Loopback port for --tunnel-proxy (default: 47822)")
    parser.add_argument("--tunnel-backend", default="ollama", choices=["ollama", "lmstudio"], help="Local LLM backend behind --tunnel-proxy")
    parser.add_argument("--tunnel-secret", default="", help="Bearer secret for --tunnel-proxy (auto-generated if omitted)")

    args = parser.parse_args()

    if args.install:
        return run_install(args.extension_id.strip() or None)
    if args.uninstall:
        return run_uninstall()
    if args.native_host:
        return run_native_host_loop()
    if args.uri:
        return handle_uri_launch(args.uri, port=args.port)
    if args.tunnel_proxy:
        serve_tunnel_proxy(
            port=args.tunnel_port,
            backend=args.tunnel_backend,
            secret=args.tunnel_secret.strip() or None,
        )
        return 0

    serve_http(port=args.port, token=args.token.strip() or None, quiet=False)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
