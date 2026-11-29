# DIA — Development Roadmap (Evidence-Based)

**Last Audited:** 2026-11-29  
**Baseline:** HLD V2.0 (`docs/HLD.md`) + `docs/DECISIONS.md`  
**Current Branch:** `project_audit_environment_migration`  

> Tasks are marked **Complete** only when implemented in code and verified. Partially implemented or broken items are marked **Incomplete** or **Blocked**.

---

## PHASE 0: Repository and Environment Foundation

### Completed Tasks
- [x] Monorepo directory structure created (`apps/api`, `apps/web`, `supabase/migrations`, `docs`)
- [x] Design documents preserved (`docs/DIA-V1.0.md`, `docs/DIA-V2.0.md`, `docs/HLD.md`, `docs/DECISIONS.md`)
- [x] `.gitignore` and `.env.example` created without real secrets
- [x] Git repository initialized with commit history on `master` and `project_audit_environment_migration`

### Incomplete Tasks
- [ ] Create Python virtual environment (`apps/api/.venv`) on the new Windows machine and install dependencies
- [ ] Install Node.js dependencies (`apps/web/node_modules`) on the new Windows machine
- [ ] Create local `apps/api/.env` and `apps/web/.env.local` with valid credentials
- [ ] Create missing `scripts/` and `.github/` CI directories (if required)
- [ ] Update `docs/DECISIONS.md` and `README.md` to document the Custom JWT Auth decision (superseding AD-03/AD-25)

### Blockers
- No `.venv`, `node_modules`, or `.env` files exist on the new machine yet.
- `apps/api/requirements.txt` is missing `passlib[bcrypt]` required by `apps/api/app/core/auth.py`.

### Dependencies
- Python 3.12.10 (installed), Node.js v26.13.1 / npm 11.20.0 (installed), Supabase project credentials, at least one AI provider key.

### Next Executable Action
- Add `passlib[bcrypt]` (or `bcrypt`) to `apps/api/requirements.txt`, create `apps/api/.venv`, and run `pip install -r requirements.txt` and `cd apps/web && npm install`.

### Acceptance Criteria
- `apps/api/.venv` activates cleanly and imports `app.main:app` without `ImportError`.
- `apps/web` runs `npm run lint` and `npm run build` without errors.
- `GET /health` returns `{"status": "ok", "service": "dia-api"}`.

---

## PHASE 1: Database and Backend

### Completed Tasks
- [x] Initial PostgreSQL schema migration written (`supabase/migrations/001_initial_schema.sql`) with 10 tables, indexes, triggers, and seed patterns
- [x] FastAPI application scaffolded (`apps/api/app/main.py`) with CORS and versioned `/api/v1` router
- [x] SQLAlchemy models and Pydantic schemas implemented for all core entities
- [x] Problem CRUD, Analysis CRUD, Solution CRUD, Learning Record upsert, and Analytics endpoints implemented (`apps/api/app/api/routes.py`)

### Incomplete Tasks
- [ ] Fix double `/api/v1` prefix on `auth_routes.py` included in `routes.py`
- [ ] Fix `apps/api/app/core/auth.py` to read `settings.JWT_SECRET_KEY` instead of `os.environ`
- [ ] Implement `GET /api/v1/revisions` endpoint (HLD V2.0 §7.4)
- [ ] Replace permissive `USING (true)` RLS policies in Supabase with secure access controls protecting `profiles.password_hash` and user data
- [ ] Verify live Supabase PostgreSQL connectivity and schema state from the new machine

### Blockers
- Auth endpoints are unreachable at `/api/v1/auth/*` due to double prefix.
- `passlib` missing from `requirements.txt`.
- RLS policies currently provide zero isolation via PostgREST.

### Dependencies
- Phase 0 environment setup + Supabase PostgreSQL connection string (`SUPABASE_DB_URL`).

### Next Executable Action
- Fix `auth_routes.py` prefix (remove `/api/v1` from `auth_routes.py` or include `auth_router` directly in `main.py`), update `auth.py` to use `settings.JWT_SECRET_KEY`, and verify `/api/v1/auth/register` and `/api/v1/auth/login`.

### Acceptance Criteria
- User can register, log in, and fetch `/api/v1/me` and `/api/v1/auth/me` with a valid JWT.
- All Problem, Solution, Learning Record, Revision, and Analytics endpoints persist and isolate data by `user_id`.
- `profiles.password_hash` and user tables are not readable via Supabase `anon` key.

---

## PHASE 2: AI Intelligence Engine

### Completed Tasks
- [x] Provider abstraction (`LLMProvider`) and implementations for Groq, Gemini, and OpenRouter (`apps/api/app/providers/`)
- [x] `ProviderManager` with primary/fallback ordering and retry logic on 429/5xx/timeouts
- [x] Six logical agents implemented (`analyzer`, `pattern_detector`, `solution_generator`, `complexity_analyzer`, `explanation_generator`, `learning_recommender`) with Pydantic output validation
- [x] `OrchestrationService` and `OrchestrationContext` with conditional skipping and confidence feedback loop
- [x] `POST /api/v1/problems/{id}/analyze-full` endpoint

### Incomplete Tasks
- [ ] Fix duplicate `AgentRun` (`run2`) creation in `OrchestrationService.analyze_problem`
- [ ] Populate `input_tokens` and `output_tokens` in `AgentRun` records
- [ ] Implement persistent analysis caching by `(problem_id, model, prompt_version)` (HLD V2.0 §6.3)
- [ ] Move Gemini API key from URL query parameter to `x-goog-api-key` header
- [ ] Verify live inference against configured free-tier provider(s)

### Blockers
- No AI provider API keys configured in local `.env` on the new machine.

### Dependencies
- Phase 1 backend & database operational; valid `GROQ_API_KEY`, `GEMINI_API_KEY`, or `OPENROUTER_API_KEY`.

### Next Executable Action
- Fix the duplicate `run2` tracking and token logging in `apps/api/app/services/orchestration.py`, then test `/api/v1/problems/{id}/analyze-full` with a valid provider key.

### Acceptance Criteria
- `/api/v1/problems/{id}/analyze-full` completes end-to-end, persists analysis/patterns/solutions/agent_runs, and caches repeated requests.

---

## PHASE 3: Frontend

### Completed Tasks
- [x] Next.js 14 + React 18 + TypeScript + Tailwind CSS initialized (`apps/web/`)
- [x] Pages scaffolded: `/`, `/login`, `/register`, `/dashboard`, `/problems`, `/problems/new`, `/problems/[id]`, `/analytics`
- [x] `lib/api.ts` and `hooks/useApi.ts` implemented for FastAPI communication with Bearer JWT
- [x] `useAuth.ts` updated to call custom JWT backend endpoints

### Incomplete Tasks
- [ ] Migrate `dashboard/page.tsx`, `problems/page.tsx`, `problems/new/page.tsx`, and `problems/[id]/page.tsx` off `getSupabase()` to `lib/api.ts`
- [ ] Add URL ingestion UI on `/problems/new` wired to `POST /api/v1/ingest/url`
- [ ] Add `/analytics` navigation link in `Navbar.tsx`
- [ ] Add missing HLD V2.0 views (Pattern Library, Revision Manager, Settings) — post-MVP if deferred
- [ ] Run `npm run lint` and `npm run build` after `npm install`

### Blockers
- `node_modules` not installed on this machine.
- Core pages (`dashboard`, `problems`, `problems/new`, `problems/[id]`) still rely on `getSupabase()` / `supabase.auth.getSession()`, which breaks under custom JWT auth.

### Dependencies
- Phase 0 (`npm install`) and Phase 1 (fixed `/api/v1/auth/*` endpoints).

### Next Executable Action
- Run `npm install` in `apps/web`, then refactor `dashboard`, `problems`, `problems/new`, and `problems/[id]` to use `lib/api.ts`.

### Acceptance Criteria
- `npm run lint` and `npm run build` pass with zero errors.
- Users can register, log in, create/import problems, trigger AI analysis, view solutions, and view analytics without `getSupabase()`.

---

## PHASE 4: Integration

### Completed Tasks
- [x] `analytics/page.tsx` integrated with `/api/v1/analytics*`
- [x] `useAuth.ts` integrated with `/api/v1/auth/*` (pending backend prefix fix)
- [x] Backend modules for URL ingestion (`/api/v1/ingest/url`), Docker sandbox (`/api/v1/execute`), and test generation (`/api/v1/testing/*`) implemented

### Incomplete Tasks
- [ ] End-to-end verification of Auth -> Problem CRUD -> AI Analysis -> Learning Record -> Analytics flow
- [ ] Frontend integration for URL ingestion (`/api/v1/ingest/url`)
- [ ] Align `apps/web/playwright.config.ts` (`localhost:3002` vs `localhost:3000`) and run E2E tests
- [ ] Docker sandbox integration (blocked on machines without Docker)

### Blockers
- Split-brain auth/data layer between `useAuth.ts` (FastAPI JWT) and problem/dashboard pages (`getSupabase()`).
- Backend double `/api/v1` auth prefix.

### Dependencies
- Phases 1, 2, and 3 completed.

### Next Executable Action
- Complete P0-1 through P0-6, then run an end-to-end smoke test across frontend and backend locally.

### Acceptance Criteria
- Full user journey works locally without browser console errors or 404/500 API responses.

---

## PHASE 5: Deployment

### Completed Tasks
- [x] `apps/web/vercel.json` created
- [x] `apps/api/Dockerfile` created

### Incomplete Tasks
- [ ] Fix `apps/api/Dockerfile` `CMD` syntax (`--host`, `--port`)
- [ ] Update `apps/web/vercel.json` to remove obsolete Supabase env vars
- [ ] Deploy backend to Railway and configure production env vars (`JWT_SECRET_KEY`, `CORS_ORIGINS`, `SUPABASE_DB_URL`, AI keys)
- [ ] Deploy frontend to Vercel with `NEXT_PUBLIC_API_URL` pointing to Railway
- [ ] Verify production health, auth, and persistence

### Blockers
- Broken `Dockerfile` CMD.
- Unsecured RLS policies and default `JWT_SECRET_KEY`.
- No verified local build on current machine yet.

### Dependencies
- Phase 4 integration verified locally.

### Next Executable Action
- Fix `apps/api/Dockerfile` and `apps/web/vercel.json` after local stabilization.

### Acceptance Criteria
- Railway `/health` returns 200 over HTTPS; Vercel frontend authenticates and persists data to Supabase PostgreSQL.

---

## PHASE 6: Testing and Stabilization

### Completed Tasks
- [x] Backend test files written (`tests/test_phase0.py`, `test_database.py`, `test_ai_providers.py`, `test_integration.py`, `test_deferred_features.py`)
- [x] Playwright E2E test suite scaffolded (`apps/web/tests/e2e/*.test.ts`)

### Incomplete Tasks
- [ ] Install `pytest` and run full backend test suite on current machine
- [ ] Fix `test_database.py` (avoid top-level DB connection on import) and `test_integration.py` (create `Profile` before `Problem` to satisfy FK)
- [ ] Run Playwright E2E suite against running local frontend + backend
- [ ] Verify user data isolation and security hardening (strong `JWT_SECRET_KEY`, restricted `CORS_ORIGINS`, RLS lockdown)

### Blockers
- `pytest` and Playwright not installed on current machine (`node_modules` and `.venv` absent).

### Dependencies
- Phases 0–4 complete.

### Next Executable Action
- After Phase 0 setup, run `pytest` in `apps/api` and record exact pass/fail baseline.

### Acceptance Criteria
- 100% of backend unit/integration tests pass (with Docker tests clearly skipped if Docker is unavailable).
- Frontend `tsc --noEmit`, `npm run lint`, `npm run build`, and Playwright E2E tests pass.
