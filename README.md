# DIA — DSA Intelligence Agent

**DIA** (DSA Intelligence Agent) is a full-stack interactive Data Structures & Algorithms learning studio built to train **Brute Force → Better → Optimal** engineering intuition—combining AI multi-agent reasoning, blurred-by-default solutions, interactive visual state-machine simulators, 2-speaker neural voice coaching (`DIA Pulse`), a 9-language user-kernel Code Editor, and 4-platform judge synchronization.

- **Live Web App:** https://dia-three-gray.vercel.app
- **Live API:** https://dia-api-7lpq.onrender.com

---

## Core Capabilities

| Feature | Details |
| :--- | :--- |
| **3-Stage Optimal Thinker Progression** | Every analyzed problem teaches **Brute Force → Better / Optimized → Optimal** bottlenecks and mental leaps in **Python, C++, and Rust**. |
| **Blurred-by-Default Solution Shield** | All 3 solution stages start frosted/blurred (`blur-[9px]`) so you stay in problem-solving mode—unlock any individual stage anytime and **Re-Blur** immediately. |
| **9-Language Practice & Playground IDE** | Built-in Monaco editor (`C++ 20`, `Python 3`, `C 17`, `Java 17`, `JavaScript`, `TypeScript`, `Rust`, `GDScript`, `Go`) on every problem screen AND standalone via **`/playground`**. |
| **User-First 3-Tier Code Execution** | Runs on your **browser CPU/WASM Web Workers** first, pairs optionally with your **Local OS Kernel (`127.0.0.1:47821`)**, or falls back to a sandboxed compiler for compiled languages. |
| **Interactive Algorithm Visualizer** | Step-by-step **Graph, Tree, Array/Two-Pointer, and 2D DP Grid** simulations with clickable element/cell inspection, quiz checkpoints, custom input, and resizable stages. |
| **`DIA Pulse` Voice Coach** | Synchronized Alex (Candidate) & Maya (Mentor) neural TTS walkthroughs (`edge-tts`) that always conclude with a complete Mentor resolution or Candidate confirmation. |
| **4-Judge Sync & Recruiter Portfolio** | Import from **LeetCode**, **Codeforces**, **CodeChef**, & **GeeksforGeeks**; sign in with Google/GitHub/Codeforces OAuth; verify official `AC` submissions; and share `/portfolio/<id>`. |
| **3 Co-Existing Themes** | **`Rust Arena`** (Dark Default), **`Oxide Vellum`** (Light), and **`Rosé'n Pine`** (Pink & Black) with mouse-motion-only elevating DP tiles (`0%` idle distraction). |

---

## Step-by-Step Guide: How to Use DIA Efficiently

### Step 1 — Launch & Pick Your Study Vibe
1. Open https://dia-three-gray.vercel.app.
2. Sign in with **Google**, **GitHub**, **Codeforces**, your email/password, or click **Try Instant Demo Account** on `/` to explore immediately.
3. Choose any of the **3 themes** from the top Navbar at any time:
   - **`Rust Arena`** (Dark obsidian + copper/emerald)
   - **`Vellum Light`** (Warm archival engineering paper)
   - **`Rosé'n Pine`** (Pink & Black — sakura rose `#FF6BA9` + pine mint `#6EE7B7`)

### Step 2 — Link Your Competitive Profiles (`/platforms`)
1. Open **Platforms** in the top menu.
2. Under **Social & Single Sign-On**, connect **Google**, **GitHub**, or **Codeforces** (or enter your **LeetCode**, **Codeforces**, **CodeChef**, or **GeeksforGeeks** handle directly).
3. *(Optional)* Load the Manifest V3 **DIA Companion Extension** from `apps/extension/` (`chrome://extensions` → **Developer mode** → **Load unpacked** → select `apps/extension/`) for 1-click judge detection, automatic code prefill on submit, and automatic `Accepted (AC)` verdict syncing.

### Step 3 — Import Any Question (`/problems/new`)
1. Go to **Problems → Import Problem** (or click **Browse Live Questions**).
2. Either paste a URL from LeetCode, Codeforces, CodeChef, or GeeksforGeeks and click **Fetch Problem**, or search live questions across all 4 platforms by topic/company tag and click **Load Question**.
3. Save to open your dedicated problem workspace (`/problems/<id>`).

### Step 4 — Train Like an Optimal Thinker (`/problems/<id>`)
Your problem workspace defaults to **Practice Mode** with a draggable horizontal split divider (`50/50`, `58/42`, `70/30` presets or drag freely) and vertically resizable simulator & editor panels:
1. **Read & Attempt Independently First:** Draft your brute-force or optimal attempt right inside the built-in **Code Editor** and press **Run Local** to execute test inputs.
2. **Debug Mentally with the Visual Simulator:** Click **Launch Interactive Simulator** to trace pointers, DP transitions, or graph waves step by step. Click any array box, graph node, or DP table cell to inspect its live state.
3. **Listen on the Go (`DIA Pulse`):** Use the standalone Voice Coach card in the right pane to hear Alex & Maya explain the key insight step-synced to the visualizer.
4. **Use the Progressive Safety Net Without Spoiling Yourself:**
   - Need a gentle nudge? Open **Progressive Socratic Hints** (`Unlock Hint 1 → 2 → 3`).
   - Run **Analyze with AI** to generate all 3 stages (**Brute Force**, **Better / Optimized**, **Optimal**) with Big-O proofs and bottleneck callouts. Every code block stays **blurred by default**—click **Reveal** only on the stage you want to inspect, then click **Re-Blur** or **Load in Editor**.
5. **Submit & Verify Official AC:** Click **Submit Code to \<Platform\>** inside the editor to copy/dispatch your code to the original judge, then click **Verify Official AC** to stamp your Learning Tracker and **SM-2 Spaced-Repetition Queue** (`/revisions`).
6. **Share Your Verified Proof:** Grab your login-free link from **Platforms → Open Portfolio** (`/portfolio/<user_id>`) to showcase verified ratings, solve independence rate, and official `AC` submissions.

### Step 5 — Experiment Anytime in the Standalone Code Editor (`/playground`)
- Click **Code Editor** in the top menu (works even before signing in!) to test snippets across **all 9 languages** or load quick DSA templates (`Two Sum`, `Sliding Window`, `GDScript Kadane`, `Rust Partition`).

---

## Step-by-Step Guide: How to Connect Your Local OS Kernel

By default, DIA executes code cleanly without uploading your drafts for fast languages:
- **Tier 1 (Zero Setup — Browser CPU/WASM):** **JavaScript**, **TypeScript**, and **GDScript** run in ephemeral **Web Workers** on your browser CPU (`5s` timeout); **Python 3** runs inside an isolated **Pyodide WebAssembly** worker on your device.
- **Tier 2 (Full Native OS Kernel — Recommended for C/C++/Rust/Java/Go/Godot):** Connect the 1-file DIA Local OS Kernel Companion (`apps/runner/dia_local_runner.py`) so DIA compiles and runs directly with your machine's own compilers (`g++`, `gcc`, `rustc`, `javac`, `go`, `python3`, `node`, `godot`).
- **Tier 3 (Automatic Fallback):** If no Local OS Kernel Runner is active when you run `C`, `C++`, `Rust`, `Java`, or `Go`, DIA uses a sandboxed remote compiler API (`Wandbox`) when enabled.

### Connecting Your Local OS Kernel in 1 Click

#### Step 1 — One-Time 10-Second Setup (No Admin Required)
Click **`Connect Kernel`** in any DIA Code Editor (on `/problems/<id>` or `/playground`). If you haven't installed the helper yet, DIA gives you a single one-line command tailored to your OS (and automatically wires in the **DIA Companion Extension ID** if installed):

- **Windows (PowerShell):**
  ```powershell
  irm https://dia-three-gray.vercel.app/api/kernel/install.ps1 | iex
  ```
- **macOS / Linux:**
  ```bash
  curl -fsSL https://dia-three-gray.vercel.app/api/kernel/install.sh | sh
  ```

This registers the lightweight `dia-kernel://` OS protocol handler (plus the `com.dia.kernel` Chrome/Edge Native Messaging host if you pass `--extension-id` or use the extension).

#### Step 2 — Permanent 1-Click Connect (Zero Copy-Paste)
- **With DIA Chrome/Edge Extension:** Connects silently over OS `stdin/stdout` pipes (`Native Pipe · N`) with **zero open localhost ports** and zero popups.
- **Without Extension (Any Browser):** Click **`Connect Kernel`** — your browser wakes `dia-kernel://pair?token=...`, auto-pairs a fresh cryptographic nonce with Chrome Private Network Access (`Access-Control-Allow-Private-Network: true`), and turns **`OS Kernel Live`**.

*(Advanced/Manual mode: you can still run `python apps/runner/dia_local_runner.py` directly and paste `X-DIA-Runner-Token` under **Advanced: Manual Terminal Token**.)*

#### Step 3 — Run Code Natively on Your Machine
Pick your language (`C++ 20`, `Rust`, `Java 17`, `Python 3`, `GDScript`, etc.), enter optional test input under **`Custom Stdin`**, and click **`Run Local`**. DIA executes via your native OS compilers (`g++`, `gcc`, `rustc`, `javac`, `go`, `python3`, `node`, `godot`) inside throwaway `tempfile.TemporaryDirectory()` sandboxes (`10s` timeout, `64KB` limit).

#### Security Guarantees of `dia_local_runner.py`
- **Dual-Mode Zero-Trust Auth:** Native Messaging mode opens **no TCP port** and only permits your explicit extension origin; Loopback mode binds strictly to `127.0.0.1:47821`, restricts origins (`https://dia-three-gray.vercel.app` & `localhost`), sets `Access-Control-Allow-Private-Network: true`, and requires constant-time `X-DIA-Runner-Token` matching + strict `dia-kernel://` origin/token validation.
- **Execution Isolation:** Runs every submission inside a throwaway `tempfile.TemporaryDirectory()` deleted immediately after execution, uses `subprocess.run(..., shell=False)`, enforces a hard `10s` timeout, and caps payloads/output at `64KB`.

---

## Step-by-Step Guide: Run Local LLMs (Ollama / LM Studio) & BYOK

To avoid free-tier cloud API rate limits (`429`) or run completely on your own GPU:

1. **Install a local model runtime:** Install [Ollama](https://ollama.com/download) (or [LM Studio](https://lmstudio.ai/)) and pull a coding model:
   ```powershell
   ollama pull qwen2.5-coder:7b
   ```
   *(Ensure Ollama or LM Studio's local server on port `1234` is running.)*
2. **Start/pair DIA's local runner:** Run `python apps/runner/dia_local_runner.py` or click **`Connect Kernel`** in the **Code Editor**.
3. **Select your local model in DIA:** Click **`AI Engine`** in DIA's navbar → **`Local LLM`** → **`Scan Local`** → pick `qwen2.5-coder:7b` → **`Save Engine Settings`**.
4. **Optional BYOK (Bring Your Own Key):** Inside **`AI Engine` → `Bring Your Own Key`**, enter a Groq, Gemini, OpenRouter, Cerebras, or Mistral API key. Keys stay strictly in browser `localStorage`, travel per-request via `X-User-LLM-*` headers, and are never logged or stored on DIA servers.

### Optional: Share Your Local GPU with Render via a Secure Cloudflare Tunnel
If you want your hosted Render backend (`dia-api-7lpq`) or phone to reach your PC's GPU safely (protected by a Bearer token & strict `/v1/models` + `/v1/chat/completions` path allowlist):
1. Start DIA's auth-guarded tunnel proxy (instead of exposing port `11434` directly):
   ```powershell
   python apps/runner/dia_local_runner.py --tunnel-proxy --tunnel-backend ollama
   ```
2. Expose port `47822` with Cloudflare's free tunnel:
   ```powershell
   cloudflared tunnel --url http://127.0.0.1:47822
   ```
3. Set `LOCAL_LLM_BASE_URL=https://<your-tunnel-url>/v1`, `LOCAL_LLM_MODEL=qwen2.5-coder:7b`, and `LOCAL_LLM_API_KEY=<printed-secret>` in Render Environment.

---

## Architecture & Repository Structure

```text
DIA/
├── apps/
│   ├── api/                 # Modular FastAPI monolith + 2-stage consolidated AI pipeline + global canonical cache + multi-provider pool + security middleware
│   │   ├── app/
│   │   │   ├── agents/      # Analyzer, Pattern, 3-Stage Solution, Complexity, Explainer, Recommender, VisualTrace, AudioExplainer
│   │   │   ├── api/         # Auth, Problems, Platforms, OAuth (Google/GitHub/Codeforces), Portfolio
│   │   │   ├── core/        # JWT/bcrypt auth, config, sliding-window RateLimitMiddleware & SecurityHeadersMiddleware
│   │   │   ├── execution/   # Isolated Docker sandbox (no-network, non-root, read-only FS)
│   │   │   ├── ingestion/   # SSRF-hardened 4-judge URL ingestion + live question catalog
│   │   │   └── testing/     # Bounded boundary, randomized & differential generators
│   │   ├── tests/           # Pytest suites (incl. test_security_hardening.py & test_docker_sandbox.py)
│   │   └── Dockerfile       # Production Render container image
│   ├── web/                 # Next.js 16 App Router + 3 Themes + Monaco IDE + Browser Workers + Playwright E2E
│   ├── runner/              # Single-file Local OS Kernel Companion (dia_local_runner.py)
│   └── extension/           # Manifest V3 Companion Extension (1-Click Sync, Judge Auto-Fill & AC Watcher)
├── .github/workflows/ci.yml # GitHub Actions CI (Frontend Typecheck + Backend Unit/Security Suite)
├── render.yaml              # Render Docker service blueprint
└── README.md
```

---

## Local Development, Security & Docker Verification

### Prerequisites
- Python `3.11+`, Node.js `20+`
- PostgreSQL (Neon or local Postgres)
- Docker Desktop (optional — required only for running the Docker sandbox & container test suites)

### 1. Run Backend API Locally
```bash
cd apps/api
python -m venv .venv
# Windows: .venv\Scripts\activate   |   Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
cp ../../.env.example .env         # Configure DATABASE_URL, JWT_SECRET_KEY (>=32 chars), GROQ_API_KEY / GEMINI_API_KEY
uvicorn app.main:app --reload --port 8001
```

### 2. Run Frontend Locally
```bash
cd apps/web
npm install
echo "NEXT_PUBLIC_API_URL=http://localhost:8001" > .env.local
npm run dev                        # Runs on http://localhost:3001
```

### 3. Run Unit, Security & Docker Sandbox Tests (`pytest`)
Make sure **Docker Desktop** is running first if you want the container tests to execute live:

```bash
cd apps/api
# Security, SSRF, Rate-Limit & DoS bounds tests:
pytest tests/test_security_hardening.py -v

# Live Docker Python/C++ sandbox isolation & Dockerfile healthcheck tests:
pytest test_deferred_features.py tests/test_docker_sandbox.py -v

# Full backend suite:
pytest -v
```

### 4. Run End-to-End UI Tests (`Playwright`)
```bash
cd apps/web
PLAYWRIGHT_BASE_URL=http://localhost:3001 PLAYWRIGHT_API_URL=http://127.0.0.1:8001 npx playwright test --workers=2
```

---

## Security Posture

- **SSRF Defense:** Problem URL ingestion parses URLs with strict scheme (`http`/`https`), port (`80`/`443`), credential, IP-literal rejection, and exact judge hostname allowlists (`platform_detector.py`).
- **Rate Limiting & Anti-Abuse:** Sliding-window per-IP rate limiting on Auth, AI generation, Ingestion, and Execution endpoints + strict Pydantic bounds (`ge`/`le`) preventing payload OOM attacks.
- **Auth & Token Hygiene:** `bcrypt` password hashing with constant-time dummy verification on unknown emails, `#token=` URL-fragment delivery for OAuth logins, and runtime fail-safe rotation if a weak default JWT secret is ever detected in production.
- **HTTP Headers & CSP:** Both FastAPI and Next.js attach `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`, and `Content-Security-Policy`.

---

## License

MIT
