"""Tests for DIA Local OS Kernel Runner v4.1 (PNA headers, dia-kernel:// URI, Token Rotation & Native Messaging)."""

import importlib.util
import json
import os
import struct
import subprocess
import sys
import threading
from http.server import ThreadingHTTPServer
from pathlib import Path

import httpx
import pytest

REPO_ROOT = Path(__file__).resolve().parents[3]
RUNNER_PATH = REPO_ROOT / "apps" / "runner" / "dia_local_runner.py"
PUBLIC_RUNNER_PATH = REPO_ROOT / "apps" / "web" / "public" / "kernel" / "dia_local_runner.py"


def _load_runner_module():
    spec = importlib.util.spec_from_file_location("dia_local_runner", str(RUNNER_PATH))
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_public_kernel_copy_matches_canonical_runner():
    assert RUNNER_PATH.exists(), f"Missing canonical runner: {RUNNER_PATH}"
    assert PUBLIC_RUNNER_PATH.exists(), f"Missing Next.js public copy: {PUBLIC_RUNNER_PATH}"
    assert RUNNER_PATH.read_bytes() == PUBLIC_RUNNER_PATH.read_bytes()


def test_parse_dia_kernel_uri_valid_and_rejects_malicious():
    runner = _load_runner_module()
    tok = "AbCdEfGhIjKlMnOpQrStUvWx_123456"
    parsed_tok, parsed_origin = runner.parse_dia_kernel_uri(
        f"dia-kernel://pair?token={tok}&origin=https://dia-three-gray.vercel.app"
    )
    assert parsed_tok == tok
    assert parsed_origin == "https://dia-three-gray.vercel.app"

    bad_uris = [
        f"http://pair?token={tok}&origin=https://dia-three-gray.vercel.app",
        f"dia-kernel://exec?token={tok}&origin=https://dia-three-gray.vercel.app",
        f"dia-kernel://pair?token={tok}&origin=https://evil.example.com",
        "dia-kernel://pair?token=short&origin=https://dia-three-gray.vercel.app",
        "dia-kernel://pair?token=bad;rm+-rf+/&origin=https://dia-three-gray.vercel.app",
    ]
    for uri in bad_uris:
        with pytest.raises(ValueError):
            runner.parse_dia_kernel_uri(uri)


def test_loopback_pna_headers_and_token_rotation():
    runner = _load_runner_module()
    initial_token = "InitToken_1234567890abcdef"
    rotated_token = "RotatedToken_0987654321fedc"
    runner.set_session_token(initial_token)

    server = ThreadingHTTPServer(("127.0.0.1", 0), runner.RunnerHandler)
    port = server.server_address[1]
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()

    try:
        base = f"http://127.0.0.1:{port}"

        # 1. Chrome Private Network Access (PNA) preflight from allowed origin
        opt_ok = httpx.options(
            f"{base}/health",
            headers={
                "Origin": "https://dia-three-gray.vercel.app",
                "Access-Control-Request-Method": "GET",
                "Access-Control-Request-Private-Network": "true",
            },
        )
        assert opt_ok.status_code == 204
        assert opt_ok.headers.get("Access-Control-Allow-Origin") == "https://dia-three-gray.vercel.app"
        assert opt_ok.headers.get("Access-Control-Allow-Private-Network") == "true"

        # 2. Evil origin must NOT receive Access-Control-Allow-Origin
        opt_evil = httpx.options(
            f"{base}/health",
            headers={"Origin": "https://attacker.example.com"},
        )
        assert opt_evil.headers.get("Access-Control-Allow-Origin") is None

        # 3. /health paired status toggles accurately
        h_unpaired = httpx.get(f"{base}/health").json()
        assert h_unpaired["ok"] is True
        assert h_unpaired["paired"] is False

        h_paired = httpx.get(f"{base}/health", headers={"X-DIA-Runner-Token": initial_token}).json()
        assert h_paired["paired"] is True

        # 4. Internal token rotation requires matching CONTROL_SECRET
        rot_bad = httpx.post(
            f"{base}/internal/rotate-token",
            headers={"X-DIA-Control-Secret": "wrong-secret"},
            json={"token": rotated_token},
        )
        assert rot_bad.status_code == 403

        rot_ok = httpx.post(
            f"{base}/internal/rotate-token",
            headers={"X-DIA-Control-Secret": runner.CONTROL_SECRET},
            json={"token": rotated_token},
        )
        assert rot_ok.status_code == 200

        # 5. Old token rejected, rotated token executes Python cleanly with stdin
        r_old = httpx.post(
            f"{base}/run",
            headers={"X-DIA-Runner-Token": initial_token},
            json={"language": "python", "source_code": "print(1)", "stdin": ""},
        )
        assert r_old.status_code == 401

        r_new = httpx.post(
            f"{base}/run",
            headers={"X-DIA-Runner-Token": rotated_token},
            json={"language": "python", "source_code": "print(int(input()) + 5)", "stdin": "37\n"},
        )
        assert r_new.status_code == 200
        body = r_new.json()
        assert body["status"] == "success"
        assert body["stdout"].strip() == "42"
    finally:
        server.shutdown()
        server.server_close()


def _frame_native(payload: dict) -> bytes:
    raw = json.dumps(payload).encode("utf-8")
    return struct.pack("<I", len(raw)) + raw


def _read_framed_native(stream: bytes, offset: int = 0) -> tuple[dict, int]:
    (length,) = struct.unpack("<I", stream[offset : offset + 4])
    start = offset + 4
    end = start + length
    return json.loads(stream[start:end].decode("utf-8")), end


def test_native_messaging_stdio_pipe_health_and_run():
    wire = _frame_native({"type": "health"}) + _frame_native(
        {
            "type": "run",
            "language": "python",
            "source_code": "print(int(input()) * 2)",
            "stdin": "21\n",
        }
    )

    proc = subprocess.run(
        [sys.executable, "-u", str(RUNNER_PATH), "--native-host"],
        input=wire,
        capture_output=True,
        timeout=15,
        env={**os.environ, "PYTHONUNBUFFERED": "1"},
    )
    assert proc.returncode == 0, f"Native host failed: {proc.stderr.decode('utf-8', errors='replace')}"

    health_resp, pos = _read_framed_native(proc.stdout, 0)
    assert health_resp["ok"] is True
    assert health_resp["engine"] == "native-messaging-kernel"
    assert "python" in health_resp["toolchains"]

    run_resp, _ = _read_framed_native(proc.stdout, pos)
    assert run_resp["ok"] is True
    assert run_resp["status"] == "success"
    assert run_resp["engine"] == "Native OS Kernel (Extension Pipe)"
    assert run_resp["stdout"].strip() == "42"


def test_loopback_authenticated_shutdown_endpoint():
    runner = _load_runner_module()
    tok = "ShutdownToken_1234567890abcdef"
    runner.set_session_token(tok)

    server = ThreadingHTTPServer(("127.0.0.1", 0), runner.RunnerHandler)
    port = server.server_address[1]
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()

    try:
        base = f"http://127.0.0.1:{port}"
        bad = httpx.post(
            f"{base}/shutdown",
            headers={"X-DIA-Runner-Token": "wrong-token-12345678"},
            json={},
        )
        assert bad.status_code == 401

        ok = httpx.post(
            f"{base}/shutdown",
            headers={"X-DIA-Runner-Token": tok},
            json={},
        )
        assert ok.status_code == 200
        assert ok.json() == {"ok": True, "shutdown": True}

        t.join(timeout=2.0)
        assert not t.is_alive(), "Runner HTTP thread failed to shut down"
    finally:
        server.server_close()


def test_local_llm_models_and_generate_endpoints(monkeypatch):
    runner = _load_runner_module()
    tok = "LlmBridgeToken_1234567890abcd"
    runner.set_session_token(tok)

    def fake_http_json_request(url: str, payload=None, timeout: float = 1.5):
        if url.endswith("/api/tags"):
            return {"models": [{"name": "qwen2.5-coder:7b"}]}
        if url.endswith("/v1/models"):
            return {"data": [{"id": "deepseek-r1-distill"}]}
        if url.endswith("/api/generate"):
            assert payload["model"] == "qwen2.5-coder:7b"
            return {"response": '{"ok": true}', "prompt_eval_count": 40, "eval_count": 20}
        raise AssertionError(f"Unexpected URL: {url}")

    monkeypatch.setattr(runner, "_http_json_request", fake_http_json_request)

    server = ThreadingHTTPServer(("127.0.0.1", 0), runner.RunnerHandler)
    port = server.server_address[1]
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()

    try:
        base = f"http://127.0.0.1:{port}"
        assert httpx.get(f"{base}/llm/models").status_code == 401

        r_models = httpx.get(f"{base}/llm/models", headers={"X-DIA-Runner-Token": tok})
        assert r_models.status_code == 200
        backends = r_models.json()["backends"]
        assert backends["ollama"]["available"] is True
        assert backends["ollama"]["models"] == ["qwen2.5-coder:7b"]
        assert backends["lmstudio"]["models"] == ["deepseek-r1-distill"]

        r_unauth = httpx.post(
            f"{base}/llm/generate",
            headers={"X-DIA-Runner-Token": "wrong"},
            json={"backend": "ollama", "model": "qwen2.5-coder:7b", "prompt": "hi"},
        )
        assert r_unauth.status_code == 401

        r_bad_backend = httpx.post(
            f"{base}/llm/generate",
            headers={"X-DIA-Runner-Token": tok},
            json={"backend": "evil-remote", "model": "m", "prompt": "hi"},
        )
        assert r_bad_backend.status_code == 400

        r_ok = httpx.post(
            f"{base}/llm/generate",
            headers={"X-DIA-Runner-Token": tok},
            json={"backend": "ollama", "model": "qwen2.5-coder:7b", "prompt": "solve two sum"},
        )
        assert r_ok.status_code == 200
        body = r_ok.json()
        assert body["ok"] is True
        assert body["content"] == '{"ok": true}'
        assert body["input_tokens"] == 40
    finally:
        server.shutdown()
        server.server_close()


def test_tunnel_proxy_bearer_auth_allowlist_and_forwarding(monkeypatch):
    runner = _load_runner_module()
    secret = "dia_tunnel_secret_9876543210abcdef"

    def fake_http_json_request(url: str, payload=None, timeout: float = 10.0):
        if url == "http://127.0.0.1:11434/v1/models":
            return {"object": "list", "data": [{"id": "qwen2.5-coder:7b"}]}
        if url == "http://127.0.0.1:11434/v1/chat/completions":
            assert payload["model"] == "qwen2.5-coder:7b"
            return {
                "id": "chatcmpl-test",
                "choices": [{"message": {"role": "assistant", "content": '{"ok": true}'}}],
                "usage": {"prompt_tokens": 12, "completion_tokens": 5},
            }
        raise AssertionError(f"Unexpected upstream URL: {url}")

    monkeypatch.setattr(runner, "_http_json_request", fake_http_json_request)

    handler_cls = runner.create_tunnel_proxy_handler(secret=secret, backend="ollama")
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler_cls)
    port = server.server_address[1]
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()

    try:
        base = f"http://127.0.0.1:{port}"
        r_health = httpx.get(f"{base}/health")
        assert r_health.status_code == 200
        assert r_health.json()["engine"] == "dia-tunnel-proxy"
        assert secret not in r_health.text

        assert httpx.get(f"{base}/v1/models").status_code == 401
        assert httpx.get(f"{base}/v1/models", headers={"Authorization": "Bearer wrong"}).status_code == 401

        r_models = httpx.get(f"{base}/v1/models", headers={"Authorization": f"Bearer {secret}"})
        assert r_models.status_code == 200
        assert r_models.json()["data"][0]["id"] == "qwen2.5-coder:7b"

        # Non-allowlisted Ollama management routes remain blocked even with valid Bearer token
        r_blocked = httpx.post(
            f"{base}/api/delete",
            headers={"Authorization": f"Bearer {secret}"},
            json={"name": "qwen2.5-coder:7b"},
        )
        assert r_blocked.status_code == 404

        assert httpx.post(f"{base}/v1/chat/completions", json={"model": "m", "messages": []}).status_code == 401

        r_chat = httpx.post(
            f"{base}/v1/chat/completions",
            headers={"Authorization": f"Bearer {secret}"},
            json={"model": "qwen2.5-coder:7b", "messages": [{"role": "user", "content": "hi"}]},
        )
        assert r_chat.status_code == 200
        assert r_chat.json()["choices"][0]["message"]["content"] == '{"ok": true}'
    finally:
        server.shutdown()
        server.server_close()
