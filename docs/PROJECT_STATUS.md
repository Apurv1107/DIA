# DIA — Project Status Report

**Audit Date:** 2026-11-29  
**Branch:** `project_audit_environment_migration` (HEAD: `8a7fbce`)  
**Workspace Root:** `C:\Users\Apurv\.gemini\antigravity\worktrees\DIA\project_audit_environment_migration`  
**OS / Environment:** Windows, Python 3.12.10, Node.js v26.13.1, npm 11.20.0, Git 2.56.1  

---

## 1. Executive Summary

- **Current Development Status:** DIA is a partially integrated monorepo (`apps/api` FastAPI backend + `apps/web` Next.js frontend + `supabase/migrations` PostgreSQL schema). Core backend modules, AI agent orchestration, and Next.js pages have been written, but a recent architectural pivot from Supabase Auth to custom JWT authentication (`8a7fbce`) left the frontend, backend, database RLS policies, and dependencies in an inconsistent, non-working state. Additionally, the project has been migrated to a new Windows machine where no local dependencies (`pip` packages, `node_modules`), `.env` files, or Docker are installed.
- **Actual Working Features (Verified Locally):**
  - Repository structure, Git history, and Python syntax compilation (`py_compile` on `main.py`, `routes.py`, `auth_routes.py`, `auth.py`) are intact.
  - Runtime execution of the backend, frontend, database, and test suites could **not** be verified on this machine because dependencies and `.env` credentials are not installed.
- **Overall Readiness:** **Not ready for local execution or production deployment.** Both local development and cloud deployment are blocked by critical bugs introduced during the custom-JWT migration, missing Python dependencies, broken Dockerfile syntax, and unconfigured environment variables.
- **Critical Blockers:**
  1. **Double `/api/v1` prefix on auth routes** (`apps/api/app/api/routes.py` + `auth_routes.py`) — all auth endpoints are mounted at `/api/v1/api/v1/auth/*` instead of `/api/v1/auth/*`.
  2. **Missing `passlib[bcrypt]` dependency** (`apps/api/requirements.txt`) — `apps/api/app/core/auth.py` imports `passlib.context.CryptContext`, which is not in `requirements.txt`, causing an `ImportError` on startup.
  3. **Broken `Dockerfile` CMD** (`apps/api/Dockerfile`) — `CMD ["uvicorn", "app.main:app", "host", "0.0.0.0", "port", "8000"]` is missing `--` before `host` and `port`.
  4. **Split-brain Frontend Auth & Data Access** — `useAuth.ts` uses custom JWT (`/api/v1/auth/*`), while `dashboard/page.tsx`, `problems/page.tsx`, `problems/new/page.tsx`, and `problems/[id]/page.tsx` still call `getSupabase()` / `supabase.auth.getSession()`.
  5. **Permissive RLS Policies (`USING (true)`)** (`supabase/migrations/001_initial_schema.sql`) — exposes all tables (including `profiles.password_hash`) if accessed via Supabase PostgREST.
  6. **New Machine Environment Unprovisioned** — no `.venv`, no Python packages installed, no `node_modules`, no `.env` / `.env.local`, and no Docker daemon.
- **Recommended Next Milestone:** **Stabilize Local Environment & Fix P0 Auth/Wiring Blockers** — provision `.venv` and `node_modules`, create `.env`/`.env.local`, fix `routes.py`, `auth.py`, `requirements.txt`, `Dockerfile`, and migrate remaining frontend pages from `getSupabase()` to `lib/api.ts`.

---

## 2. Completed Features (Implemented & Verified by Inspection)

> Note: Because Python packages, `node_modules`, and `.env` credentials are not present on this machine, runtime verification could not be executed. The items below are verified by static code inspection and `py_compile`.

| Feature | Relevant Files | Verification Performed | Result |
|---|---|---|---|
| Monorepo & Git repository setup | `apps/api/`, `apps/web/`, `supabase/migrations/`, `docs/` | `git status`, `git log`, directory scan | Clean working tree; 10+ commits on `project_audit_environment_migration` |
| FastAPI app scaffold & health endpoint | `apps/api/app/main.py` | `python -m py_compile`, code review | `/health` and CORS middleware configured; syntax valid |
| SQLAlchemy ORM models (10 tables) | `apps/api/app/models/*.py` | Code review | All 10 HLD V2.0 tables modeled (`Profile`, `Problem`, `ProblemAnalysis`, `Pattern`, `ProblemPattern`, `Solution`, `TestCase`, `ExecutionResult`, `LearningRecord`, `AgentRun`) |
| Pydantic request/response schemas | `apps/api/app/schemas/*.py` | Code review | Schemas defined for problem, analysis, solution, learning, auth |
| Problem CRUD & Learning Record APIs | `apps/api/app/api/routes.py` | `python -m py_compile`, code review | `POST/GET/PUT/DELETE /api/v1/problems`, `POST/GET /api/v1/learning-records`, `GET /api/v1/me` implemented |
| Analytics API endpoints | `apps/api/app/api/routes.py` | Code review | `/api/v1/analytics`, `/api/v1/analytics/patterns`, `/api/v1/analytics/progress` implemented; separates `is_ai_generated=True` vs `False` |
| AI Provider abstraction & fallback | `apps/api/app/providers/{base,groq,gemini,openrouter,manager}.py` | Code review | `LLMProvider` ABC, Groq/Gemini/OpenRouter HTTPX clients, retry + fallback logic implemented |
| 6-Agent AI Orchestration pipeline | `apps/api/app/agents/*.py`, `apps/api/app/services/{orchestration,context}.py` | Code review | Real prompts & JSON schema parsing for all 6 agents, conditional skipping, confidence feedback loop, DB persistence |
| Next.js App Router & Tailwind setup | `apps/web/package.json`, `apps/web/next.config.js`, `apps/web/tailwind.config.js` | Code review | Next.js 14.2, React 18, TypeScript 5.4, Tailwind 3.4 configured |
| Analytics Dashboard UI | `apps/web/src/app/analytics/page.tsx` | Code review | Calls FastAPI `/api/v1/analytics*` via `lib/api.ts` |
| Authentication UI (Login / Register) | `apps/web/src/app/login/page.tsx`, `apps/web/src/app/register/page.tsx`, `apps/web/src/hooks/useAuth.ts` | Code review | Wired to custom JWT endpoints (blocked by backend double-prefix bug) |

---

## 3. Partially Completed Features

1. **Authentication Migration (Supabase Auth -> Custom JWT)**
   - *Implemented:* `apps/api/app/core/auth.py`, `apps/api/app/api/auth_routes.py`, `apps/api/app/core/security.py`, `apps/web/src/hooks/useAuth.ts`, `profiles.password_hash` in `001_initial_schema.sql`.
   - *Remaining:* Fix double `/api/v1` router prefix, add `passlib[bcrypt]` to `requirements.txt`, read `JWT_SECRET_KEY` from `settings` instead of `os.environ`, update `docs/DECISIONS.md` and `README.md`, and remove leftover `@supabase/supabase-js` auth calls from frontend pages.
2. **Frontend-to-Backend API Integration**
   - *Implemented:* `apps/web/src/lib/api.ts`, `apps/web/src/hooks/useApi.ts`, `analytics/page.tsx`, `useAuth.ts`.
   - *Remaining:* `dashboard/page.tsx`, `problems/page.tsx`, `problems/new/page.tsx`, and `problems/[id]/page.tsx` still use `getSupabase()` directly instead of FastAPI endpoints. `Navbar.tsx` lacks a link to `/analytics`.
3. **Platform URL Ingestion**
   - *Implemented:* Backend `apps/api/app/ingestion/{router,platform_detector,leetcode,codechef}.py` (`POST /api/v1/ingest/url`).
   - *Remaining:* No frontend UI on `/problems/new` to submit a LeetCode/CodeChef URL and preview/save the fetched problem.
4. **Remote Code Execution Sandbox & Advanced Testing**
   - *Implemented:* Backend `apps/api/app/execution/{router,sandbox,models}.py` (`POST /api/v1/execute`) and `apps/api/app/testing/{router,generator}.py` (`POST /api/v1/testing/*`).
   - *Remaining:* No frontend UI integration; Docker is not installed on the current machine; `execution_results` / `test_cases` persistence from sandbox runs is not wired.
5. **AI Orchestration Telemetry & Caching**
   - *Implemented:* `AgentRun` records created in `orchestration.py`.
   - *Remaining:* `input_tokens` and `output_tokens` are never populated in `_complete_agent_run`; `run2` in `analyze_problem` creates a duplicate `AgentRun` that stays in `"started"` status; no analysis caching by `(problem_id, model, prompt_version)` as specified in HLD V2.0 Section 6.3.

---

## 4. Missing Features (Compared to HLD V2.0)

| HLD V2.0 Component | Status | Notes |
|---|---|---|
| `GET /api/v1/revisions` endpoint | Missing | Specified in HLD V2.0 §7.4; not present in `apps/api/app/api/routes.py` |
| Analysis caching (problem + model + prompt_version) | Missing | Specified in HLD V2.0 §6.3; `analyze_problem` always invokes LLM providers |
| DSA Pattern Library page | Missing | Specified in HLD V2.0 §5.1 (#5); no `/patterns` page in `apps/web/src/app/` |
| Learning History & Revision Manager pages | Missing | Specified in HLD V2.0 §5.1 (#6, #7); no dedicated UI views |
| Settings page | Missing | Specified in HLD V2.0 §5.1 (#8); no `/settings` page |
| Documentation files (`SDD.md`, `API.md`, `DATABASE.md`) | Missing | Referenced in HLD V2.0 §9; not present in `docs/` |
| `supabase/seed.sql`, `scripts/`, `.github/` workflows | Missing | Listed in `README.md` & HLD V2.0 §9; absent from repository |
| `apps/web/src/features/` | Missing | Listed in `README.md` & HLD V2.0 §9; absent from `apps/web/src/` |

---

## 5. Broken Features

1. **Auth Endpoints (`/api/v1/auth/*`):** `auth_routes.py` defines `prefix="/api/v1/auth"` and `routes.py` includes it under `prefix="/api/v1"`, resulting in `/api/v1/api/v1/auth/{register,login,logout,me}`. Frontend `useAuth.ts` calls `/api/v1/auth/*`, which will return `404 Not Found`.
2. **Backend Startup / Auth Hashing:** `apps/api/app/core/auth.py` imports `passlib.context.CryptContext`, which is missing from `apps/api/requirements.txt`.
3. **JWT Secret Loading Mismatch:** `apps/api/app/core/auth.py` uses `os.environ.get("JWT_SECRET_KEY", SECRET_KEY)` instead of `settings.JWT_SECRET_KEY` (which reads `.env` via `pydantic-settings`). Tokens signed/verified with `.env` vs `os.environ` can diverge.
4. **Docker Container Startup (`apps/api/Dockerfile`):** `CMD ["uvicorn", "app.main:app", "host", "0.0.0.0", "port", "8000"]` is invalid CLI syntax (missing `--` flags before `host` and `port`).
5. **Frontend Problem Creation (`apps/web/src/app/problems/new/page.tsx`):** Checks `supabase.auth.getSession()`, which is always `null` under custom JWT auth, throwing `"Not authenticated"`.
6. **Frontend Dashboard & Problem Pages:** `dashboard/page.tsx`, `problems/page.tsx`, and `problems/[id]/page.tsx` require `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` and query Supabase directly without Supabase Auth sessions.
7. **Backend Test Suite (`apps/api/tests/test_database.py` & `test_integration.py`):** `test_database.py` executes `Base.metadata.create_all(engine)` at module import time against `SUPABASE_DB_URL` (fails if unconfigured). `test_integration.py` creates `Problem` records with random `uuid4()` `user_id` values without inserting a `Profile` row, which violates `problems.user_id` foreign key constraint on PostgreSQL.

---

## 6. Security Findings

### Critical
- **SEC-01: Permissive RLS Policies on All Tables (`supabase/migrations/001_initial_schema.sql:194-220`)**  
  All user-owned tables (`profiles`, `problems`, `problem_analyses`, `solutions`, `learning_records`, `agent_runs`) use `FOR ALL USING (true)` and `WITH CHECK (true)`. Because `profiles` stores `password_hash`, any client with the Supabase `anon` key can query `profiles.password_hash` and read/modify/delete all users' data via PostgREST.
- **SEC-02: Hardcoded Default JWT Secret (`apps/api/app/core/auth.py:18`, `apps/api/app/core/config.py:11`, `.env.example:7`)**  
  `JWT_SECRET_KEY` defaults to `"dia-secret-key-change-in-production"`. If deployed without overriding `JWT_SECRET_KEY`, attackers can forge valid JWTs for any `user_id`.

### High
- **SEC-03: Unvalidated `CORS_ORIGINS` / Wildcard Methods & Headers (`apps/api/app/main.py:13-19`)**  
  `allow_credentials=True` with `allow_methods=["*"]` and `allow_headers=["*"]`; acceptable in dev if `CORS_ORIGINS` is restricted, but must be strictly locked to the Vercel production URL before deployment.
- **SEC-04: `passlib` + `bcrypt` Missing / Deprecated Maintenance**  
  `passlib` is unmaintained and incompatible with `bcrypt>=4.1` in some Python 3.12 environments without pinning; missing from `requirements.txt` entirely.

### Medium
- **SEC-05: Client-Side JWT Storage in `localStorage` (`apps/web/src/hooks/useAuth.ts:51`)**  
  `dia_token` is stored in `localStorage`, making it accessible to any XSS payload (as opposed to `HttpOnly` cookies).
- **SEC-06: Gemini API Key in URL Query String (`apps/api/app/providers/gemini.py:32`)**  
  Passes `?key={self.api_key}` in the URL rather than `x-goog-api-key` header, which can leak into HTTP client logs or exception traces.
- **SEC-07: Error Details Returned to Client (`apps/api/app/api/routes.py:262`)**  
  `detail=f"AI analysis failed: {str(e)}"` exposes internal exception strings to API callers.

### Low
- **SEC-08: `vercel.json` Still References Legacy Supabase Env Vars (`apps/web/vercel.json:7-11`)**  
  Documents `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` for Vercel deployment even though auth moved to FastAPI.

---

## 7. Environment Migration Findings

- **Old Machine Paths Found:** None. No hardcoded `C:\`, `D:\`, `Users\`, or `AppData\` paths were found in source code.
- **Current Project Root:** `C:\Users\Apurv\.gemini\antigravity\worktrees\DIA\project_audit_environment_migration`
- **Localhost URL References (Legitimate Dev Defaults):**
  - `apps/api/app/core/config.py:28-30` (`API_URL`, `FRONTEND_URL`, `CORS_ORIGINS`)
  - `apps/web/src/lib/api.ts:1` (`http://localhost:8000`)
  - `apps/web/playwright.config.ts:11` (`http://localhost:3002` — note port `3002` mismatch vs `3000` in `CORS_ORIGINS`)
  - `apps/web/tests/e2e/api.test.ts:9` (`http://localhost:8000`)
- **Tooling Status on Current Machine:**
  - `git`: `2.56.1.windows.1` (Installed)
  - `python`: `3.12.10` (Installed; only `pip 25.0.1` present, no `.venv`)
  - `node`: `v26.13.1` (Installed)
  - `npm`: `11.20.0` (Installed)
  - `pnpm`: Not installed (not required; project uses `npm` + `package-lock.json`)
  - `docker`: Not installed (blocks Docker-based code execution sandbox and local container testing)
- **Missing Environment Files:**
  - `apps/api/.env` (missing)
  - `apps/web/.env.local` (missing)
- **Missing Environment Variables (to be populated locally, never committed):**
  - Backend (`apps/api/.env`): `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_URL`, `JWT_SECRET_KEY` (strong random secret), at least one AI key (`GROQ_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`), `CORS_ORIGINS`.
  - Frontend (`apps/web/.env.local`): `NEXT_PUBLIC_API_URL` (and temporarily `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` until Supabase client calls are removed).
- **Required Local Setup Actions (Pending User Approval):**
  1. Create Python virtual environment in `apps/api/.venv` and install `requirements.txt` (after adding `passlib[bcrypt]` / `bcrypt`).
  2. Run `npm install` in `apps/web`.
  3. Create `apps/api/.env` and `apps/web/.env.local` from templates with valid credentials.

---

## 8. Deployment Readiness

| Layer | Target | Readiness | Blockers |
|---|---|---|---|
| **Frontend** | Vercel (`apps/web`) | **Not Ready** | Pages still call `getSupabase()`; `vercel.json` references legacy Supabase env vars; `npm install` & `next build` not verified on current machine |
| **Backend** | Railway (`apps/api`) | **Not Ready** | `Dockerfile` `CMD` syntax broken; `passlib` missing from `requirements.txt`; `/api/v1/api/v1/auth` double prefix; no `railway.toml`/`railway.json` |
| **Database** | Supabase PostgreSQL | **Not Ready** | RLS policies are wide open (`USING (true)`); `profiles.password_hash` exposed if PostgREST is enabled; live DB connectivity not yet verified from new machine |
| **AI Providers** | Groq / Gemini / OpenRouter | **Unverified** | Implementation exists, but no API keys configured on this machine to verify live inference |
| **Authentication** | Custom JWT | **Broken** | Double route prefix, missing `passlib`, `os.environ` vs `settings` mismatch, frontend split-brain |

---

## 9. Remaining Work (Prioritized Backlog)

### P0 — Critical Blockers
| ID | Description | Relevant Files | Dependencies | Acceptance Criteria | Est. Effort |
|---|---|---|---|---|---|
| **P0-1** | Fix double `/api/v1` prefix on auth router | `apps/api/app/api/routes.py`, `apps/api/app/api/auth_routes.py` | None | `/api/v1/auth/{register,login,logout,me}` respond with 200/201/401 (no `/api/v1/api/v1/...`) | 15m |
| **P0-2** | Add `passlib[bcrypt]` (or `bcrypt` directly) to `requirements.txt` and fix `auth.py` to use `settings.JWT_SECRET_KEY` | `apps/api/requirements.txt`, `apps/api/app/core/auth.py` | None | `uvicorn app.main:app` starts cleanly; register & login hash/verify passwords and sign tokens with `settings.JWT_SECRET_KEY` | 30m |
| **P0-3** | Fix `Dockerfile` `CMD` flags (`--host`, `--port`) | `apps/api/Dockerfile` | P0-2 | `docker build` & `docker run` (or Railway build) starts `uvicorn` on `0.0.0.0:8000` | 10m |
| **P0-4** | Migrate frontend pages (`dashboard`, `problems`, `problems/new`, `problems/[id]`) from `getSupabase()` to FastAPI `lib/api.ts` | `apps/web/src/app/dashboard/page.tsx`, `apps/web/src/app/problems/**/*.tsx` | P0-1 | All pages work with custom JWT (`dia_token`) and zero `getSupabase()` calls | 3h |
| **P0-5** | Lock down Supabase RLS policies (or revoke PostgREST `anon`/`authenticated` access to `profiles` and user tables) | `supabase/migrations/001_initial_schema.sql` (new migration) | None | `anon` key cannot read `profiles.password_hash` or any user's problems/solutions/records | 1h |
| **P0-6** | Provision local dev environment on new Windows machine (`.venv`, `pip install`, `npm install`, `.env`, `.env.local`) | `apps/api/.env`, `apps/web/.env.local` | P0-2 | Backend `/health` returns 200 and frontend `npm run build` succeeds locally | 30m |

### P1 — Required for MVP
| ID | Description | Relevant Files | Dependencies | Acceptance Criteria | Est. Effort |
|---|---|---|---|---|---|
| **P1-1** | Implement `GET /api/v1/revisions` endpoint per HLD V2.0 §7.4 | `apps/api/app/api/routes.py` | P0-6 | Returns problems due for revision (`next_revision_at <= now()`) for `current_user` | 1h |
| **P1-2** | Fix `AgentRun` duplicate `run2` bug and populate `input_tokens`/`output_tokens` | `apps/api/app/services/orchestration.py` | P0-6 | Each pipeline step creates exactly 1 `AgentRun` with accurate final status and token counts | 1h |
| **P1-3** | Implement analysis caching by `(problem_id, model, prompt_version)` per HLD V2.0 §6.3 | `apps/api/app/services/orchestration.py` | P1-2 | Repeated `/analyze-full` calls return cached analysis unless `force=true` | 1.5h |
| **P1-4** | Wire URL ingestion UI on `/problems/new` to `POST /api/v1/ingest/url` | `apps/web/src/app/problems/new/page.tsx` | P0-4 | Users can paste a LeetCode/CodeChef URL to auto-fill problem fields | 1.5h |
| **P1-5** | Fix backend tests (`test_database.py`, `test_integration.py`) to not fail on missing `Profile` FK or unconfigured DB | `apps/api/tests/*.py` | P0-1, P0-2 | `pytest` runs cleanly with mocked/isolated test fixtures and passes 100% | 2h |
| **P1-6** | Update `docs/DECISIONS.md`, `README.md`, and `apps/web/vercel.json` to reflect custom JWT auth | `docs/DECISIONS.md`, `README.md`, `apps/web/vercel.json` | P0-1 | Docs accurately describe current auth and env vars | 30m |

### P2 — Important Improvements
| ID | Description | Relevant Files | Dependencies | Acceptance Criteria | Est. Effort |
|---|---|---|---|---|---|
| **P2-1** | Add `/analytics` link to `Navbar.tsx` and align `playwright.config.ts` port (`3000` vs `3002`) | `apps/web/src/components/Navbar.tsx`, `apps/web/playwright.config.ts` | P0-4 | Navbar navigates to `/analytics`; Playwright E2E suite runs against `npm run dev` | 30m |
| **P2-2** | Move Gemini API key from query param to `x-goog-api-key` header | `apps/api/app/providers/gemini.py` | None | Gemini requests authenticate via header | 15m |
| **P2-3** | Enforce non-default `JWT_SECRET_KEY` when not in dev mode & sanitize 502 error details | `apps/api/app/core/config.py`, `apps/api/app/api/routes.py` | P0-2 | App refuses weak default secret in production; internal errors logged, not leaked | 45m |

### P3 — Future Enhancements
| ID | Description | Relevant Files | Dependencies | Acceptance Criteria | Est. Effort |
|---|---|---|---|---|---|
| **P3-1** | Add Pattern Library, Revision Manager, and Settings frontend pages | `apps/web/src/app/` | P1-1 | Users can browse DSA patterns, review due revisions, and manage preferences | 4h |
| **P3-2** | Wire Docker sandbox execution & test generation UI + `ExecutionResult` DB persistence | `apps/api/app/execution/`, `apps/web/` | Docker installed | Users can run generated solutions against test cases in isolated containers | 4h |
| **P3-3** | Add GitHub Actions CI workflow for lint, typecheck, and pytest | `.github/workflows/` | P1-5 | PRs automatically run backend pytest and frontend lint/build | 1h |
