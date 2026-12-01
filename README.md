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

### Connecting Your Local OS Kernel in 4 Steps

#### 1. Verify at least one local compiler/runtime is on your `PATH`
- **Python:** `python --version` or `python3 --version`
- **C / C++:** `gcc --version` / `g++ --version` (Linux/macOS Xcode CLT, or MinGW-w64 / MSYS2 on Windows)
- **Rust:** `rustc --version` ([rustup.rs](https://rustup.rs/))
- **Java:** `javac -version` & `java -version`
- **JavaScript / Go / Godot:** `node --version`, `go version`, `godot --version`

#### 2. Start the DIA Local OS Kernel Companion
From the root of the repository (works identically whether you are using the live Vercel site `https://dia-three-gray.vercel.app` or local `http://localhost:3001`):

```bash
python apps/runner/dia_local_runner.py
```

*(On Windows if `python3` isn't aliased, use `py apps/runner/dia_local_runner.py` or `python apps/runner/dia_local_runner.py`.)*

Your terminal will print:

```text
================================================================
DIA Local OS Kernel Companion Runner is LIVE
Endpoint     : http://127.0.0.1:47821
Toolchains   : python, cpp, c, rust, java, javascript, go
Pairing Token: <32-character-session-token>
Paste this Pairing Token into DIA Code Editor -> Local Kernel Runner.
================================================================
```

#### 3. Pair It Inside the DIA Code Editor
1. In any DIA **Code Editor** panel (on `/problems/<id>` in **Practice Mode** or on `/playground`), open the **`User OS Kernel Bridge`** console tab below the editor.
2. Paste the **Pairing Token** printed in your terminal (stored locally in your browser's `localStorage`).
3. Click **`Test Kernel Link`** — the status badge switches to **`Connected (python, cpp, ...)`**.

#### 4. Run Code Natively on Your Machine
Pick your language (`C++ 20`, `Rust`, `Java 17`, `Python 3`, `GDScript`, etc.), enter optional test input under **`Custom Stdin`**, and click **`Run Local`**. The console badge will display **`Local OS Kernel (127.0.0.1)`** along with execution latency in milliseconds.

#### Security Guarantees of `dia_local_runner.py`
- **Loopback-only binding:** Listens strictly on `127.0.0.1:47821` (never exposed to LAN/WAN).
- **Zero-trust CORS & Token Auth:** Accepts requests strictly from `https://dia-three-gray.vercel.app` and `http://localhost:3001`, requiring the per-session constant-time `X-DIA-Runner-Token`.
- **Execution Isolation:** Runs every submission inside a throwaway `tempfile.TemporaryDirectory()` deleted immediately after execution, uses `subprocess.run(..., shell=False)`, enforces a hard `10s` timeout, and caps payloads/output at `64KB`.

---

## Architecture & Repository Structure

```text
DIA/
├── apps/
│   ├── api/                 # Modular FastAPI monolith + 6-agent pipeline + security middleware
│   │   ├── app/
│   │   │   ├── agents/      # Analyzer, Pattern, 3-Stage Solution, Complexity, Explainer, Recommender, VisualTrace, AudioExplainer
│   │   │   ├── api/         # Auth, Problems, Platforms, OAuth (Google/GitHub/Codeforces), Portfolio
│   │   │   ├── core/        # JWT/bcrypt auth, config, sliding-window RateLimitMiddleware & SecurityHeadersMiddleware
│   │   │   ├── execution/   # Isolated Docker sandbox (no-network, non-root, read-only FS)
│   │   │   ├── ingestion/   # SSRF-hardened 4-judge URL ingestion + live question catalog
│   │   │   └── testing/     # Bounded boundary, randomized & differential generators
│   │   ├── tests/           # Pytest suites (incl. test_security_hardening.py & test_docker_sandbox.py)
│   │   └── Dockerfile       # Production Render container image
│   ├── web/                 # Next.js 14 App Router + 3 Themes + Monaco IDE + Browser Workers + Playwright E2E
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
