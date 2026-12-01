# DIA (DSA Intelligence Agent) — Comprehensive Audit & Next-Phase Recommendations

> **Audit Date:** 2026-12-02 (Updated Post-Remediation, Audit Cleanup & Live Verification)  
> **Environments Verified Live:**
> - **Frontend:** `https://dia-three-gray.vercel.app` (Next.js 14.2.35 App Router — `dpl_CnZ1NAY3uSXDEHPrcwiegrXNAaev`, `0` runtime errors in past 24h)
> - **Backend API:** `https://dia-api-7lpq.onrender.com` (FastAPI behind Cloudflare / Render Docker — `/health` `200 OK` with `X-Request-ID` correlation)
> - **Repository Ground Truth:** `Apurv1107/DIA` (`main` @ `38b8b51` + post-audit cleanup PR)

---

## 1. Executive Summary & Priority Matrix

DIA V4.1 shipped 3 co-existing themes (`Rust Arena`, `Oxide Vellum`, `Rosé'n Pine`), a 6-agent AI pipeline (`Brute Force → Better → Optimal`), blurred-by-default solutions, interactive state-machine visualizers with `DIA Pulse` 2-speaker neural TTS, a 9-language Monaco IDE with 1-Click Local OS Kernel (`dia-kernel://` + Chrome Native Messaging + `/shutdown`), and 4-judge integration (`LeetCode`, `Codeforces`, `CodeChef`, `GeeksforGeeks`).

Following our initial live audit, we implemented **all 3 P0 critical security fixes, 11 P1 hardening/UX/compliance upgrades, and core P2 optimizations** in **PR #10 (`38b8b51`)**, verified them locally (`30 passed` security/kernel pytest suite, `next build` 22 routes, local Playwright E2E) and **live in production** across Vercel and Render.

### 1.1 Verified Live Before/After Observable Changes (`PR #10`)

| Observable Metric / Behavior | Before (`27d7207`) | After Live Deploy (`38b8b51`) | Verification Method |
| :--- | :--- | :--- | :--- |
| **Prod `/docs`, `/redoc`, `/openapi.json`** | `HTTP 200` (`48,157 B` schema exposed) | **`HTTP 404` (Disabled in prod)** | Live `fetch()` on Render |
| **Unauthed Protected Pages `401` Flood** | **`10 × HTTP 401`** across 5 routes | **`0 × HTTP 401`** (`<AuthGate>` active) | Live Playwright across 13 routes |
| **`/playground` Chrome Console Errors** | PNA `loopback` CORS `net::ERR_FAILED` | **`0` console / page errors** | Live Playwright desktop audit |
| **Mobile Sticky `<nav>` Height (`390×844`)** | `163px` (`19.3%` of screen height) | **`48px`** (`-70.5%`, hamburger drawer) | Live Playwright mobile (`390×844`) |
| **SEO / PWA Assets (`/robots.txt`, `/sitemap.xml`, `/manifest.webmanifest`, `/icon.svg`)** | All **`HTTP 404`** | All **`HTTP 200`** & Edge-cached | Live HTTP + Next build (`○ Static`) |
| **Public Zero-Login Pages (`/explore`, `/visualizers`, `/cheatsheets`, `/privacy`, `/cookies`, `/terms`)** | None (`0` routes) | All **`HTTP 200`**, `0` overflow (`4` live local visual engines on `/visualizers`) | Live Playwright + HTTP + Next build |
| **Login & Register Semantic `<h1>` + Edge Caching** | Missing (`h1 === ""`), `force-dynamic` | Present + **Static (`○`)** + legal footer links | Live Playwright DOM + Next build |
| **Wandbox Cloud Compiler Consent Gate** | Auto-enabled (`true`) without explicit gate | **Explicit opt-in (`false` default)** persisted in `dia_consent_v1` | Code audit + `/cookies` disclosure |
| **API Request Correlation (`X-Request-ID`)** | None | **Safe `X-Request-ID` echoed/generated** on all API responses | Pytest + Live `GET /health` headers |
| **Instant Demo Isolation & Tour** | Shared mutable `demo@example.com` row | **Unique `demo_<hex>@demo.dia.local`**, starter problem + **`OnboardingTour`** | Live Playwright demo flow (`5.07s`) |
| **Short Password Rejection (`7 chars`)** | Accepted (`min_length=6`) | **`HTTP 422`** with valid CORS headers | Live `POST /auth/register` probe |
| **Pytest Schema/Deprecations Warnings** | `9` warnings (`on_event`, Pydantic v1, SA 2.0) | **`0` warnings** (`38 passed, 1 deselected` — only true live LLM test skipped; `pytest.ini` configured) | Local pytest (`-k "not live" -v`) |

### 1.2 Priority Status Matrix

| Priority | Category | Finding / Deliverable | Status | Primary File(s) |
| :--- | :--- | :--- | :--- | :--- |
| **P0** | Security | Cross-tenant IDOR in `/analyze` & `/solutions` + unfiltered `list_analyses` | ✅ **Verified** | `apps/api/app/api/routes.py`, `schemas/` |
| **P0** | Security | Rate-limiter `CF-Connecting-IP`/rightmost XFF, bounded `OrderedDict`, `CORSMiddleware` outermost & `OPTIONS` bypass | ✅ **Verified** | `apps/api/app/core/rate_limit.py`, `main.py` |
| **P0** | Security / DoS | Bounded `count_range <= 500` & `count * max_len <= 25,000` on `/testing/randomized` | ✅ **Verified** | `apps/api/app/testing/router.py` |
| **P1** | Testing / UX | `<AuthGate>` stops empty shells & `10 × 401` calls across `/dashboard`, `/problems`, `/problems/[id]`, `/platforms`, `/revisions`, `/analytics` | ✅ **Verified Live** | `AuthGate.tsx`, `AuthProvider.tsx`, protected pages |
| **P1** | Testing / UX | Skip unprompted `127.0.0.1:47821/health` probe without saved token | ✅ **Verified Live** | `apps/web/src/lib/codeRunner.ts` |
| **P1** | Testing / Data | Isolated ephemeral `POST /api/v1/auth/demo-session` with starter walkthrough | ✅ **Verified Live** | `auth_routes.py`, `AuthProvider.tsx` |
| **P1** | Testing / Ext | Chrome Extension defaults to production `https://dia-api-7lpq.onrender.com` & auto-detects origin | ✅ **Verified** | `apps/extension/background.js`, `dia_bridge.js`, `platform_routes.py` |
| **P1** | Mobile Web UX | Sticky mobile `<nav>` compacted from `163px` to **`48px`** + drawer | ✅ **Verified Live** | `apps/web/src/components/Navbar.tsx` |
| **P1** | Security | Non-forgeable `companion_extension` tier separated from official server AC verification | ✅ **Verified** | `apps/api/app/api/platform_routes.py` |
| **P1** | Security | JWT `jti` revocation on `/auth/logout`, `/auth/refresh` endpoint, & `min_length=8` passwords | ✅ **Verified** | `core/auth.py`, `auth_routes.py` *(Nonce CSP + `HttpOnly` refresh cookie moved to V5)* |
| **P1** | Security | Production Swagger `/docs`, `/redoc`, `/openapi.json` disabled (`HTTP 404`) + `X-Request-ID` header | ✅ **Verified Live** | `apps/api/app/main.py`, `apps/api/app/core/rate_limit.py` |
| **P1** | Compliance | `/privacy`, `/cookies`, `/terms`, Wandbox `dia_consent_v1` opt-in, `GET /auth/export`, `DELETE /auth/me`, `PATCH /auth/privacy` | ✅ **Verified Live** | `auth_routes.py`, `privacy/page.tsx`, `cookies/page.tsx`, `terms/page.tsx` |
| **P1** | Growth | 5-step `OnboardingTour` + unauthenticated `/explore`, `/visualizers`, & `/cheatsheets` | ✅ **Verified Live** | `OnboardingTour.tsx`, `explore/page.tsx`, `visualizers/page.tsx`, `cheatsheets/page.tsx` |
| **P2** | Security / Privacy | Sanitized `LLMError` messages + `portfolio_public` toggle + non-email fallback | ✅ **Verified** | `routes.py`, `platform_routes.py` *(OIDC JWKS check moved to V5)* |
| **P2** | Perf / SEO | Removed `force-dynamic` on root, `/login`, `/register`; added `/icon.svg`, `/robots.txt`, `/sitemap.xml`, `/manifest.webmanifest` | ✅ **Verified Live** | `layout.tsx`, `robots.ts`, `sitemap.ts`, `manifest.ts` |
| **P2** | DSA Agent | Adaptive SM-2 scheduler, `POST /problems/{id}/review-code`, Stress Test & Big-O Profiler IDE tabs, **5-Rung Socratic Hint Ladder** on both `/explore` & `/problems/[id]` | ✅ **Verified** | `routes.py`, `CodeEditorWorkspace.tsx`, `explore/page.tsx`, `problems/[id]/page.tsx` |

---

## 2. End-to-End & Feature Testing Findings

### 2.1 Live Verification Matrix (`https://dia-three-gray.vercel.app` & `https://dia-api-7lpq.onrender.com`)

Executed live via headless Chromium (`Playwright`) across `1440×900` desktop and `390×844` mobile viewports, plus direct HTTP endpoint inspection:

| Route / Endpoint | Auth State | Load / Latency | Overflow (`scrollW > innerW`) | Observed Behavior & Issues |
| :--- | :--- | :--- | :--- | :--- |
| `GET /health` (API) | Public | `475ms` | N/A | `200 OK` (`{"status":"ok","service":"dia-api"}`); Cloudflare TLS & security headers attached |
| `OPTIONS /auth/login` (API) | CORS Probe | `<300ms` | N/A | Vercel origin allowed (`ACAO` + `ACAC: true`); `https://evil.example.com` rejected (`HTTP 400`) |
| `GET /` (Web) | Guest | `10.36s` *(initial cold)* | `false` (`1440px` / `390px`) | 0 JS errors; interactive Two-Pointers arena, 3 stages, speech button, Instant Demo CTA work cleanly |
| `GET /login`, `/register` | Guest | `2.23s – 2.26s` | `false` | 0 JS errors; **missing `<h1>` heading** (`h1 === ""`) for semantics/accessibility |
| `GET /playground` | Guest | `2.79s` (Authed: `2.41s`) | `false` | Editor + 9 languages + `Connect Kernel` work cleanly; **logs Chrome PNA loopback CORS error on load** |
| `GET /dashboard` | Guest / Authed | `2.52s` / `3.17s` | `false` | Guest loads empty shell + fires **3× `401`**; Authed loads `200 OK`, 0 errors |
| `GET /problems` | Guest / Authed | `2.44s` / `3.69s` | `false` | Guest fires **1× `401`**; Authed renders Problem Explorer cleanly |
| `GET /platforms` | Guest / Authed | `3.00s` / `2.71s` | `false` | Guest fires **2× `401`**; Authed loads OAuth + handle sync cleanly |
| `GET /revisions` | Guest / Authed | `2.44s` / `2.28s` | `false` | Guest fires **1× `401`**; Authed renders Spaced-Repetition Queue cleanly |
| `GET /analytics` | Guest / Authed | `2.43s` / `2.76s` | `false` | Guest fires **3× `401`**; Authed loads analytics charts cleanly |
| Demo Login (`Try Instant Demo`) | Unauthed → Authed | `5.18s` | `false` | Logs into `demo@example.com`, stores `dia_token` in `localStorage`, redirects to `/dashboard` |

### 2.2 Detailed Functional Bugs & Codebase Discrepancies

1. **P1 — Unauthenticated Protected Route Shells Trigger `401` Noise:**
   - **Evidence:** Pages like `apps/web/src/app/dashboard/page.tsx:25-52` and `apps/web/src/app/problems/page.tsx:30-43` immediately call `get(...)` inside `useEffect` without checking whether `user` or `dia_token` exists, and swallow errors silently (`catch { // Unauthenticated }`). Unauthenticated visitors browsing `/dashboard`, `/problems`, `/platforms`, `/revisions`, or `/analytics` see empty states instead of a prompt to sign in while generating **10 unnecessary `401` API responses**.
   - **Actionable Fix:** Introduce a shared `<AuthGate>` wrapper backed by a single `AuthProvider` context that short-circuits API calls when unauthenticated and renders a themed sign-in / Instant Demo / Guest Sandbox callout.
2. **P1 — False-Alarm Chrome Console Error on `/playground` (`127.0.0.1:47821`):**
   - **Evidence:** On initial mount, `CodeEditorWorkspace.tsx:203-220` unconditionally runs `probeAnyLocalKernel(savedTok)`, which executes `fetch('http://127.0.0.1:47821/health')` even when the user has never clicked `Connect Kernel` (`savedTok === ''`). On HTTPS (`https://dia-three-gray.vercel.app`), Chromium immediately logs `Access to fetch at 'http://127.0.0.1:47821/health' ... has been blocked by CORS policy: Permission was denied for this request to access the loopback address space`.
   - **Actionable Fix:** Only probe `127.0.0.1:47821/health` automatically on mount when `localStorage.getItem('dia_local_runner_token')` is non-empty (keep zero-port Chrome extension pipe probing silent on mount). Loopback probing for new pairings should run only after clicking **`Connect Kernel`**.
3. **P1 — Globally Shared Mutable Demo Account (`useAuth.ts:137-164`):**
   - **Evidence:** `demoSignIn()` authenticates every visitor worldwide into the exact same database row (`demo@example.com` / `password123`). Any visitor who imports, edits, or deletes problems modifies everyone else's demo session and risks hitting rate limits or leftover data.
   - **Actionable Fix:** Replace shared credentials with `POST /api/v1/auth/demo-session` that provisions an isolated, pre-seeded ephemeral demo user (UUID + `is_demo=True`, 24h TTL cleanup job) or serve `/explore` read-only templates with local browser persistence.
4. **P1 — Chrome Extension Hardcodes `http://localhost:8001` (`apps/extension/background.js:5`):**
   - **Evidence:** `const DEFAULT_API_BASE = "http://localhost:8001"` causes **1-Click Account Sync** and **Official AC Sync** in the extension to fail for every live production user (`https://dia-three-gray.vercel.app`), even though `manifest.json:13` grants host permission for `https://dia-api-7lpq.onrender.com/*`. Additionally, `apps/api/app/api/platform_routes.py:302` still returns stale UI copy: *"Chrome Companion auto-sync planned in Phase D"*.
   - **Actionable Fix:** Detect the active DIA tab origin (`https://dia-three-gray.vercel.app` → `https://dia-api-7lpq.onrender.com`, `localhost` → `http://localhost:8001`), persist `apiBase` from `dia_bridge.js` into `chrome.storage.local`, and update the GFG error text in `platform_routes.py`.
5. **P1 — Mobile Sticky Navbar Consumes Excessive Vertical Space (`163px`):**
   - **Evidence:** On `390×844` mobile, `Navbar.tsx` wraps logo, 3-theme pill buttons, `Sign In` + `Get Started` (or user + `Sign Out`), and the horizontal sub-nav row into a `163px` sticky header (`19.3%` of viewport height).
   - **Actionable Fix:** Collapse theme switcher and secondary nav items into a compact single-row header (`56px`) + slide-down mobile menu drawer.
6. **P2 — Duplicate `/api/v1/auth/me` Calls on Every Route Transition:**
   - **Evidence:** `useAuth()` (`apps/web/src/hooks/useAuth.ts:26-60`) uses local component state rather than React Context. Every page that mounts both `<Navbar />` and `useAuth()` triggers two identical `GET /api/v1/auth/me` round-trips per navigation.
   - **Actionable Fix:** Lift `useAuth` into a root `<AuthProvider>` context in `ThemeProvider` / `layout.tsx` and cache server responses with `SWR` or `TanStack Query`.
7. **P2 — No Client Retry / Cold-Start Messaging for Render Free Tier:**
   - **Evidence:** `apiRequest()` (`apps/web/src/lib/api.ts:58-78`) runs a single `fetch` with no timeout, no retry on `502`/`503`/network failure, and immediately treats Render's cold-start error as *"Ensure the backend server is running"*.
   - **Actionable Fix:** Add exponential-backoff retry (`2×` on `GET` when status is `502/503/504`) and a non-blocking *"Waking DIA Intelligence Engine..."* progress state after `>2.5s`.

---

## 3. Security Audit & Hardening Recommendations

### 3.1 Critical & High Findings (P0 / P1)

#### [P0-SEC-1] Cross-Tenant IDOR in Manual Analysis & Solution Creation + Unscoped `list_analyses`
- **Where:**
  - `apps/api/app/api/routes.py:180-226` (`create_analysis`, `list_analyses`)
  - `apps/api/app/api/routes.py:374-396` (`create_solution`)
  - `apps/api/app/schemas/analysis.py:14-15`, `apps/api/app/schemas/solution.py:18-19`
- **Root Cause:** Both `POST` endpoints verify ownership of the **URL path** `problem_id`, then construct the ORM row using `**analysis_in.model_dump()` / `**solution_in.model_dump()`, which includes the **request body** `problem_id`! An authenticated attacker can pass their own `problem_id` in the URL path and any victim's `problem_id` UUID in the JSON body to attach poisoned analyses/solutions to another user's problem. Meanwhile, `list_analyses` queries `ProblemAnalysis.problem_id == problem_id` without filtering `ProblemAnalysis.user_id == current_user`, exposing attacker-injected rows if present.
- **Remediation:**
  1. Remove `problem_id` from `ProblemAnalysisCreate` and `SolutionCreate` (or overwrite `payload["problem_id"] = problem_id` server-side after verifying path ownership).
  2. Filter `list_analyses` with `ProblemAnalysis.user_id == current_user`.
  3. Add an integration test verifying mismatched path/body `problem_id` cannot write cross-tenant rows.

#### [P0-SEC-2] Rate-Limiter Spoofing, Unbounded Memory Growth, & Middleware Order Bug
- **Where:** `apps/api/app/core/rate_limit.py:39-105`, `apps/api/app/main.py:19-27`
- **Root Cause:**
  1. `_client_ip()` trusts the leftmost value of `X-Forwarded-For` (`xff.split(",")[0]`). Any client can send spoofed `X-Forwarded-For: 1.2.3.<rand>` headers to bypass `auth` (`20/min`) and `ai` (`25/min`) limits—allowing brute-force attacks and LLM quota exhaustion—while growing the in-memory `_buckets` dictionary without bound (`OOM` risk on Render's 512MB instance).
  2. Because Starlette applies `add_middleware()` in reverse execution order, `RateLimitMiddleware` (`main.py:26`) executes **outside** `CORSMiddleware` (`main.py:19`). Consequently, `429` JSON responses omit `Access-Control-Allow-Origin` (causing opaque CORS errors in browsers instead of readable `"Too many requests"` messages) and `OPTIONS` preflight requests consume user rate-limit quota.
- **Remediation:**
  1. Extract client IP from `CF-Connecting-IP` (since Render routes behind Cloudflare, verified via `Server: cloudflare` header) or the rightmost untrusted hop rather than client-supplied leftmost `XFF`.
  2. Back rate-limit counters with Upstash Redis (or wrap in-memory fallback with an `LRUCache(maxsize=10_000)` + periodic sweep).
  3. Register `CORSMiddleware` **after** `RateLimitMiddleware` so CORS wraps `429` responses, and bypass rate limiting when `request.method == "OPTIONS"`.

#### [P0-SEC-3] Unbounded Array-Length DoS in `/api/v1/testing/randomized`
- **Where:** `apps/api/app/testing/router.py:23-28` (`RandomizedRequest`)
- **Root Cause:** `count_range: List[int] = Field(default=[1, 100], min_length=2, max_length=2)` checks that the list has 2 integers, not how large those integers are. An authenticated request with `{"count": 200, "count_range": [500000, 500000]}` attempts to allocate `100,000,000` integers (`>800 MB`), crashing the Render container.
- **Remediation:** Add a Pydantic `@field_validator("count_range")` enforcing `1 <= lo <= hi <= 500`, and cap `total_elements = count * hi <= 25_000`.

#### [P1-SEC-4] Forgeable "Verified Handle" & "Verified AC" Trust Boundary
- **Where:** `apps/api/app/api/platform_routes.py:385-527` (`/platforms/extension-sync`, `/platforms/extension-ac-sync`)
- **Root Cause:** Both routes accept arbitrary JSON from any bearer-authenticated caller (`requests`/`curl`) and unconditionally write `is_verified = True` and `external_verified = True`, which then appear on the **public Recruiter Portfolio** (`/portfolio/{user_id}`) as verified proof.
- **Remediation:** Distinguish provenance cleanly: mark extension/client-reported syncs as `verification_tier = "companion_extension"` and require server-side verification (via LeetCode GraphQL / Codeforces `user.status` / OAuth social match / bio token) before awarding the **`Official Judge Verified AC`** badge (`verification_tier = "judge_api_verified"`).

#### [P1-SEC-5] Auth Session, CSP & Password Policy Hardening
- **Where:** `apps/api/app/core/auth.py:17`, `auth_routes.py:35`, `routes.py`, `apps/web/next.config.js:8`
- **Findings:**
  - **XSS + `localStorage` JWT Blast Radius:** `dia_token` (valid for 7 days, no revocation) lives in `localStorage`, while `apps/web/next.config.js:8` permits `script-src 'self' 'unsafe-inline' 'unsafe-eval'`. Any future XSS bug or compromised third-party CDN script could exfiltrate 7-day tokens silently.
  - **No Token Revocation on Logout:** `POST /api/v1/auth/logout` (`auth_routes.py:126-129`) is a no-op; leaked tokens stay valid for the full 7 days.
  - **Minimal Password Policy & Missing Recovery:** `min_length=6` (`auth_routes.py:35`) with no email verification, breached-password check, or password reset endpoint.
- **Remediation:**
  1. Migrate web auth to a **15-minute access JWT held in React memory + `HttpOnly; Secure; SameSite=Lax` rotating Refresh Token cookie** backed by a `refresh_sessions` table (enabling instant logout & device revocation).
  2. Tighten Next.js CSP to **per-request nonces** (removing `'unsafe-inline'`) and self-host Monaco / Pyodide bundles or pin Subresource Integrity (`SRI`) hashes.
  3. Raise minimum password length to `8–72` characters with basic entropy check, and add signed short-lived email verification & password reset flows.

#### [P1-SEC-6] Public Production API Documentation (`/docs`, `/redoc`, `/openapi.json`)
- **Where:** `apps/api/app/main.py:17` (verified live returning `HTTP 200`, `48,157` bytes on `https://dia-api-7lpq.onrender.com/openapi.json`).
- **Remediation:** Disable interactive Swagger/OpenAPI schemas in production when `settings.RENDER_EXTERNAL_URL` is non-empty:
  ```python
  is_prod = bool(settings.RENDER_EXTERNAL_URL)
  app = FastAPI(
      title="DIA API",
      version="1.0.0",
      docs_url=None if is_prod else "/docs",
      redoc_url=None if is_prod else "/redoc",
      openapi_url=None if is_prod else "/openapi.json",
  )
  ```

### 3.2 Defense-in-Depth Findings (P2)

1. **[P2-SEC-7] Unverified OIDC `id_token` Decode (`oauth_routes.py:146-155`):** Even though tokens arrive directly over TLS from Google/LinkedIn token endpoints, verify RS256 signatures, `iss`, `aud`, `exp`, and `nonce` using cached provider JWKS (`python-jose` / `PyJWT`) instead of `_decode_jwt_payload_unverified`.
2. **[P2-SEC-8] Raw Upstream Error Details (`routes.py:271, 318, 359`):** Exception messages from `LLMError` are forwarded verbatim in `502` `detail`. Log the full error server-side with a `request_id` and return a sanitized error code/message to clients.
3. **[P2-SEC-9] Public-by-Default Recruiter Portfolio (`platform_routes.py:530-652`):** `GET /api/v1/public/portfolio/{user_id}` is enabled for every registered account without an opt-in toggle, and falls back to `profile.email.split("@")[0]` when `full_name` is blank. Add `Profile.portfolio_public = Column(Boolean, default=False)` and let users toggle visibility cleanly.

---

## 4. Data Protection Policy Blueprint

Recommended baseline aligned with **GDPR**, **India DPDP Act (2023)**, and **CCPA/CPRA**, reflecting DIA's exact schemas and external integrations.

### 4.1 Data Inventory & Storage Mapping

| Data Category | Exact Fields / Tables | Purpose of Processing | Storage Location | Retention |
| :--- | :--- | :--- | :--- | :--- |
| **Account & Identity** | `profiles` (`id`, `email`, `password_hash`, `full_name`, `avatar_url`) | Authentication, profile display, rate/quota scoping | Neon PostgreSQL (TLS + encrypted at rest) | Active account lifetime; purged within 30 days of deletion |
| **Judge & Social Links** | `platform_connections` (`platform`, `handle`, `is_verified`, `verification_token`, `profile_metadata`) | Cross-judge handle ownership & AC verification | Neon PostgreSQL (raw HTML stripped before insert) | Until user disconnects link or deletes account |
| **Problem & Study Content** | `problems`, `problem_analyses`, `solutions`, `agent_runs` | 3-stage AI analysis, visual trace & audio script persistence | Neon PostgreSQL (per-user scoped by `user_id`) | User lifetime / deleted immediately on problem or account delete |
| **Learning & Spaced Repetition** | `learning_records` (`status`, `confidence_rating`, `hint_count`, `user_notes`, `external_*`) | Progress analytics & revision scheduling (`user_notes` excluded from public portfolio) | Neon PostgreSQL | Active account lifetime |
| **Local Code & Execution I/O** | Monaco editor drafts & `stdin`/test inputs | Local browser execution (`Browser Worker` / `Pyodide`) or Local OS Kernel (`dia_local_runner.py`) | Browser `localStorage` / OS temp dir deleted immediately | Zero server persistence unless user clicks Save Solution or Cloud Fallback |

### 4.2 Third-Party Subprocessor & LLM Data Flows

| Third Party | Data Sent | Safeguard / Policy Action Required |
| :--- | :--- | :--- |
| **Vercel** *(Frontend Hosting)* | HTTP request metadata, Edge static/SSR requests | Standard DPA; no PII persisted at edge |
| **Render & Cloudflare** *(API Hosting / Proxy)* | API payloads, JWT bearer headers, client IP | Standard DPA; minimize PII in structured logs |
| **Neon** *(Serverless Postgres)* | Persistent database tables listed above | EU/US region pinning disclosure + automated encrypted backups (7–30 day PITR purge SLA) |
| **Groq / Google Gemini / OpenRouter** *(LLM Providers)* | Problem statements, tags, constraints (and future user code if Code Review is enabled) | Configure **Zero Data Retention / Opt-Out of Model Training** API tiers; **strip email/user IDs/PII** from every prompt |
| **Microsoft Edge TTS** (`edge-tts`) | Generated 2-speaker educational dialogue script text | Script contains zero PII; cache generated audio blobs privately per problem |
| **Wandbox API** *(Optional Cloud Compiler Fallback)* | User-authored C/C++/Rust/Java/Go/Python code & `stdin` when `allowCloudFallback` is checked | **Crucial Disclosure:** Warn users explicitly (*"Code sent to third-party public Wandbox compiler; disable Cloud Fallback for confidential code"*) and default `allowCloudFallback` to **opt-in** in Privacy settings |
| **jsDelivr CDN** | Browser fetches static Monaco / Pyodide WASM assets | Zero user code sent (client-side download only); pin SRI hashes |
| **OAuth & Judges** *(Google, GitHub, Codeforces, LeetCode, CodeChef, GFG)* | OAuth tokens during handshake, public profile handles & URLs | Request least-privilege OAuth scopes (`openid email profile` / `read:user user:email`); **never store judge passwords** |

### 4.3 Security Controls & User Rights Implementation Plan

1. **Encryption Everywhere:** TLS 1.2/1.3 in transit (`HSTS max-age=31536000; includeSubDomains; preload`), AES-256 managed encryption at rest on Neon, `bcrypt` password hashing, and no plaintext API secrets in repository or logs.
2. **Data Subject Rights API Endpoints (P1 Implementation):**
   - **`GET /api/v1/auth/export`:** Downloads a portable JSON bundle of the user's `Profile` (excluding `password_hash`), `Problems`, `ProblemAnalyses`, `Solutions`, `LearningRecords`, and `PlatformConnections`.
   - **`DELETE /api/v1/auth/me`:** Requires password re-entry (or recent OAuth verification) and triggers full cascade deletion via `Profile` SQLAlchemy relationships (`cascade="all, delete-orphan"` already present in `apps/api/app/models/profile.py:20-25`).
   - **`PATCH /api/v1/auth/privacy`:** Manages granular consent flags (`portfolio_public`, `allow_cloud_compiler`, `ai_history_retention`).
3. **Published Policies:** Add dedicated `/privacy` and `/terms` Next.js pages linked from `/` hero footer, `/login`, `/register`, and Android Play Store listing.

---

## 5. Site Cookie & Browser Storage Policy Audit

### 5.1 Live Inspection Results (Browser Cookies, `localStorage`, `sessionStorage`, Extension)

Live Playwright inspection on `https://dia-three-gray.vercel.app` confirmed **zero HTTP cookies (`document.cookie` / `Set-Cookie`) are currently set** and **zero `sessionStorage` keys** are used. All client persistence currently resides in `localStorage` and (optionally) the Chrome Extension's `chrome.storage.local`:

| Mechanism | Exact Key / Name | Purpose | Category | Lifespan |
| :--- | :--- | :--- | :--- | :--- |
| **`localStorage`** | `dia_token` | Stores 7-day Bearer JWT for authenticated API calls | **Strictly Necessary** *(recommend moving to `HttpOnly` refresh cookie)* | Until Sign Out or expiry |
| **`localStorage`** | `dia_theme` | Persists active theme (`arena` / `vellum` / `rose-pine`) pre-paint | **Functional Preference** | Persistent |
| **`localStorage`** | `dia_code_<scope>_<lang>` | Auto-saves unsent user code drafts in Monaco editor | **Functional Preference** | Persistent until Reset |
| **`localStorage`** | `dia_local_runner_token` | Stores ephemeral pairing secret for `127.0.0.1:47821` OS kernel | **Strictly Necessary (User-Triggered)** | Cleared on Disconnect Kernel |
| **`localStorage`** | `dia_kernel_disconnected` | Prevents auto-probing OS kernel on reload after manual Disconnect | **Functional Preference** | Cleared on Connect Kernel |
| **`localStorage`** | `dia_consent_v1` | Remembers explicit opt-in consent before transmitting code to Wandbox cloud fallback | **Functional Preference** | Persistent |
| **Extension Storage** | `diaToken`, `dia_pending_submit` | Holds DIA JWT & staged code for 1-click judge tab auto-fill | **Strictly Necessary (Extension Only)** | Persistent / cleared post-submit |
| **Third-Party Tracking** | *None* | Zero GA4, Meta Pixel, PostHog, Hotjar, or Ad cookies detected | **None** | N/A |

*(Note: When installed by user choice, the Chrome Companion Extension's `background.js` reads active login state on `leetcode.com`, `codeforces.com`, `codechef.com`, and `geeksforgeeks.org` exclusively when the user triggers **1-Click Browser Sync** or submits a judge problem—this must be disclosed clearly alongside extension installation.)*

### 5.2 Consent, Banner & Disclosure Recommendations

1. **Pre-Opt-In Truthfulness:** Because DIA sets **zero non-essential/analytics cookies today**, do **not** show an intrusive dark-pattern GDPR popup immediately on `/`—simply display a subtle footer link (**"Cookies & Storage"**) opening a clear `/cookies` page detailing all 5 `localStorage` keys above.
2. **Explicit Gate for Non-Essential Services:** Before forwarding code to third-party cloud compilers (`Wandbox`) or enabling future privacy-first product analytics (e.g., cookieless Plausible or opt-in PostHog), present a non-intrusive **"Storage & Privacy Preferences"** modal storing `dia_consent_v1` with independent toggles:
   - `Strictly Necessary` *(Always On — Auth session, local kernel pairing)*
   - `Workspace Preferences` *(On by default with opt-out — Theme selection, local draft auto-save)*
   - `External Cloud Compilers (Wandbox)` *(Explicit Opt-In for non-local compiled code execution)*
   - `Telemetry / Error Diagnostics` *(Off by default in EEA/UK until explicit Accept)*

---

## 6. Onboarding & Unauthenticated ("No-Sign-In") Experience

### 6.1 Interactive Explainer Demo for Newly Signed-In Users

Currently, a new user lands on an empty `/dashboard` (`0 Total Problems`, `0 AI Analyses`) with static shortcut cards, giving little guidance on how DIA's unique workflow fits together.

**Recommended 5-Step Interactive Tour ("Arena First-Run Quest"):**
- **Auto-Provisioned Starter Problem:** Seed every new user's workspace with 1 flagship interactive sample (*"Container With Most Water"* or *"Two Sum"*) marked `is_starter=True`, complete with pre-cached 3-Stage Analysis, VisualTrace, and `DIA Pulse` audio—zero AI wait time!
- **5 Spotlight Stops (Skippable Anytime & Replayable from Navbar `?` Help Menu):**
  1. **Blurred 3-Stage Solution Shield:** Show how Brute Force → Better → Optimal stay blurred so you test your intuition first, with a 1-click *Reveal Brute Force Hint* practice action.
  2. **Interactive State Visualizer + Quiz Checkpoint:** Let the user step forward once and answer a 1-tap invariant question.
  3. **`DIA Pulse` Voice Explainer:** Highlight the synchronized Alex & Maya audio bar (*"Listen on the go while commuting or walking"*).
  4. **Multi-Language Editor + 1-Click Local Kernel:** Show switching between Python/C++/Rust, running instantly in-browser, or pairing local `g++`/`rustc` in 1 click.
  5. **Learning Tracker & Spaced Revisions:** Have them rate confidence (`1–5`) and show how DIA schedules their next review on `/revisions`.
- **Persistence:** Add `onboarding_completed_at` on `profiles` (plus `dia_onboarding_step` fallback in `localStorage`) so the tour stays non-intrusive once completed or dismissed.

### 6.2 High-Value Features That Should Work Without Sign-In

Currently, anonymous visitors can use the Two-Pointers hero on `/`, the standalone `/playground` editor, and `/portfolio/[id]`. Expanding guest utility drastically lowers signup friction:

| Unauthenticated Route | Experience Provided (Zero Sign-In Required) | Smooth Conversion Trigger to Sign-In |
| :--- | :--- | :--- |
| **`/explore`** *(New)* | Curated library of **15–20 Top Interview Pattern Walkthroughs** (Sliding Window, Two Pointers, Binary Search on Answer, Topo Sort, 0/1 Knapsack, Trie) served from **static JSON** with full Blurred 3-Stage Code, Interactive Visualizer, `DIA Pulse` Audio, and Pre-loaded Editor (`$0` LLM cost). | Banner & Tracker CTA: *"Sign in free to save your confidence rating, schedule spaced revisions, and import ANY custom LeetCode/Codeforces question."* |
| **`/visualizers`** *(New)* | Standalone algorithm playground to load sample **Graphs, Trees, Arrays, and 2D DP Grids**, edit inputs (`nums = [...]`, `edges = [...]`), and step through state machines without an account. | *"Want AI to turn ANY problem statement into a visual trace? Sign in free →"* |
| **`/cheatsheets`** *(New)* | Public, SEO-indexed reference cards (*"When to Pick Binary Search vs DP"*, Big-O tables, C++/Python/Rust competitive coding templates with "Open in Code Editor" buttons). | Inline *"Track Mastery on These Patterns"* button. |
| **Seamless Guest-to-User Merge** | Save guest code drafts, theme, and guest problem confidence in `dia_guest_state` (`localStorage`). | On first login/register, automatically import any guest notes & playground snippets into their new account. |

---

## 7. DSA Intelligence Agent Expansion Recommendations

Today, DIA excels at generating static post-analysis explanations (`Analyzer → Pattern Detector → 3-Stage Solution → Complexity & Learning Recommender → Explainer + VisualTrace + DIA Pulse`) and provides backend endpoints for boundary/randomized/differential generation (`apps/api/app/testing/router.py`). To evolve into a true **DSA Intelligence Agent**, add these 7 closed-loop agent capabilities:

1. **Line-by-Line Live Dry-Run & Variable Trace Debugger (P1)**
   - **How:** Inject a lightweight AST/trace wrapper (`sys.settrace` in Pyodide / `dia_local_runner.py`, and debug hooks in JS/TS) that captures `(line_no, locals_snapshot, call_stack_depth, stdout_delta)` per step and highlights the active line inside Monaco alongside live variable state & recursion tree visualization.
2. **5-Rung Socratic Hint Ladder (P1)**
   - **How:** Instead of jumping straight from problem text to full code reveal, add a 5-stage progressive drawer (*Rung 1: Key Observation → Rung 2: Pattern Family → Rung 3: Invariant / Data Structure → Rung 4: State Transition / Pseudocode → Rung 5: Full Code Reveal*) that automatically increments `LearningRecord.hint_count` for honest independence analytics.
3. **Integrated Differential & Adversarial Counterexample Finder (P1)**
   - **Why:** `apps/api/app/testing/router.py` (`POST /testing/boundary`, `/randomized`, `/differential`) already exists in the backend but is **not wired into the frontend UI**!
   - **How:** Add a **"Stress Test My Code vs Brute Force"** tab inside `CodeEditorWorkspace.tsx` that fetches edge cases (empty, single element, negative overflow, sorted/reverse-sorted, duplicates, trees/graphs) and runs the user's code against the AI-generated Brute-Force oracle locally in Pyodide or Local OS Kernel until it finds the **minimal failing counterexample**.
4. **Empirical Time/Space Complexity Profiler + Recurrence Proof (P2)**
   - **How:** Run the user's solution locally across input sizes $N \in \{100, 500, 1000, 2000, 5000\}$, measure wall-clock runtime (`runtime_ms`), fit growth curves ($O(1), O(\log N), O(N), O(N\log N), O(N^2)$), and alert the learner: *"Detected ~$O(N^2)$ behavior (~380ms at N=5,000) — TLE risk for $N \le 10^5$ constraints!"*
5. **User-Code Quality, TLE/MLE & Bottleneck Refactoring Reviewer (P1)**
   - **How:** Add `POST /api/v1/problems/{id}/review-code` where the agent reviews the learner's own written solution from `CodeEditorWorkspace`, flags off-by-one bugs, integer overflow (`int` vs `long long` in C++/Java), Python recursion limits, unnecessary $O(N)$ copies inside loops, and suggests minimal targeted diffs rather than rewriting everything.
6. **Adaptive SM-2 / FSRS Spaced Repetition + Weak-Topic Knowledge Graph (P2)**
   - **Evidence:** Currently `apps/api/app/api/routes.py:570-583` uses fixed 1/3/7/14-day intervals regardless of prior streak or problem difficulty.
   - **How:** Replace with an **SM-2 or FSRS** ease-factor scheduler stored on `LearningRecord` (`ease_factor`, `interval_days`, `repetitions`), and display an interactive **Pattern Mastery & Prerequisite Graph** on `/analytics` showing which weak prerequisite (e.g., *Monotonic Stack*) blocks downstream patterns (*Histogram / Sliding Window Max*).
7. **Timed Interview Simulation Mode (P2)**
   - **How:** A 45-minute countdown toggle on `/playground` & `/problems/[id]` that hides full solutions, enforces strict hint-cost tracking, introduces a mid-interview constraint twist at minute 25 (*"Now stream is infinite / follow-up in $O(1)$ space"*), and grades Problem Framing, Complexity Defense, and Edge-Case Testing.

---

## 8. Additional Web App Observations (Performance, SEO, Accessibility & Maintainability)

1. **Root `force-dynamic` Kills Edge Caching (`apps/web/src/app/layout.tsx:7`):** `export const dynamic = 'force-dynamic'` in the root layout forces dynamic rendering across all routes. Remove it from `layout.tsx` (keep it only on auth-dependent or dynamic pages if needed) so `/`, `/login`, `/register`, `/explore`, and `/cheatsheets` can be served from Vercel's global CDN in `<50ms`.
2. **Missing Core Web Assets & SEO Foundations (Verified 404 Live):**
   - `GET /favicon.ico` → `404`
   - `GET /robots.txt` → `404`
   - `GET /sitemap.xml` → `404`
   - `GET /manifest.json` → `404`
   - Every route shares the identical static `<title>` (`DIA — DSA Intelligence Agent`). Add Next.js `app/icon.svg`, `app/robots.ts`, `app/sitemap.ts`, `app/manifest.ts`, and per-route `metadata` / OpenGraph preview cards (especially high-impact for shared `/portfolio/[id]` links on LinkedIn/GitHub).
3. **Accessibility (`a11y`) & Interactive Canvas Fallbacks:**
   - `/login` and `/register` lack an `<h1>` heading (verified live `h1: ""`), failing screen-reader landmark navigation.
   - Ensure all interactive visualizations, blur/unblur buttons (`aria-expanded`), theme toggles (`aria-pressed`), and custom `div` clickables in `/` (`page.tsx:252`) have proper `<button>` semantics and keyboard `Tab`/`Enter` focus rings (`prefers-reduced-motion` already respected cleanly on background grid).
4. **Backend Maintainability & Observability Debt:**
   - Replace deprecated `@app.on_event("startup")` (`main.py:35`) with FastAPI `lifespan`, Pydantic v1 `class Config:` with `ConfigDict`, and `declarative_base()` with `DeclarativeBase` (eliminating all 9 pytest deprecation warnings).
   - Add **structured JSON logging with `X-Request-ID` correlation**, **Sentry** exception tracking across FastAPI & Next.js, and **Prometheus/OpenTelemetry** metrics (`llm_provider_latency_ms`, `cache_hit_ratio`, `tts_generation_ms`) so provider degradation is caught proactively.
   - Provision **Upstash Redis** for shared rate limiting + short-lived LLM response caching and consider upgrading Render API from Free Tier to **Always-On Starter** before mobile launch to eliminate multi-second cold wakes.

---

## 9. Next-Horizon V5.0+ Recommended Features & Architecture

With the P0/P1 foundation and V4.2 agent enhancements verified live, the following next-wave capabilities deliver maximum learning impact and mobile readiness:

1. **Line-by-Line Live AST Variable Debugger (`sys.settrace` & Monaco Gutter Sync) [High Impact · Web + Kernel]**
   - **Capability:** Extend `dia_local_runner.py` and the Pyodide Web Worker with a bounded `sys.settrace` execution recorder (`max_steps=500`) returning `[{ line, locals, stack_depth, stdout_delta }]`.
   - **UX:** Stepping forward highlights the active source line inside Monaco, updates a live variable watch table (pointers `l`, `r`, `mid`, DP `dp[]` deltas), and lets learners inspect their *own* code failing on a Stress Test counterexample frame-by-frame.

2. **Full Differential Brute-Force Auto-Shrinker [High Impact · DSA Agent]**
   - **Capability:** Wire `POST /api/v1/testing/differential` directly into the `Stress Test` IDE tab so when a problem has an AI-generated Brute Force solution, DIA generates random valid constraint inputs locally, runs both Brute Force and the user's solution side-by-side, and shrinks the **smallest failing input** (`N=3`, e.g., `[2, -1, 2]`) upon mismatch.

3. **SSE Streaming Pipeline for AI Analysis, VisualTrace & Audio [Mobile Prerequisite · UX]**
   - **Capability:** Add `GET /api/v1/problems/{id}/analyze-stream` (`text/event-stream`) emitting stage-by-stage completion events (`problem_analyzer → pattern_detector → brute_force → optimal → complexity → explainer`) so desktop & Android clients show real-time progress without risking 30s–60s HTTP gateway timeouts on cellular networks.

4. **Shared `Upstash Redis` Store (Distributed Rate Limits, Revoked JTI Persistence & Job Queue) [Infrastructure]**
   - **Why:** Currently `RateLimitMiddleware._buckets` and `_REVOKED_JTIS` reside in single-process memory (`rate_limit.py`, `core/auth.py`), which resets on container restarts or multi-worker scaling. Moving both to Redis + TTL persists logouts across deploys and protects LLM quotas consistently.

5. **`HttpOnly` Refresh-Cookie Auth Cutover + Per-Request Nonce CSP + OIDC JWKS Verification [Defense-in-Depth]**
   - Move web JWT storage out of `localStorage` into `HttpOnly; Secure; SameSite=Lax` `/auth/refresh` cookies with Next.js middleware injecting per-request nonces so `'unsafe-inline'` can be removed from `next.config.js`, and verify Google/OIDC `id_token` signatures against cached provider JWKS endpoints in `oauth_routes.py`.

6. **Timed Mock Interview Room & Constraint-Twist Agent [Differentiator]**
   - Add a 45-minute **Interview Arena** mode on `/problems/[id]`: hides blurred code behind a confirmation lock, tracks hint penalties automatically, injects a dynamically generated follow-up constraint twist at minute 25 (*"What if the input arrives as an unbounded stream?"*), and grades Problem Framing, Invariant Proof, Big-O Defense, and Edge-Case Hygiene.

7. **Pattern Prerequisite Mastery Graph & Ephemeral Demo TTL Cleanup [Analytics + DB Hygiene]**
   - Render an interactive prerequisite DAG on `/analytics` linking foundational skills (*Prefix Sums*, *Two Pointers*, *Monotonic Stack*) to advanced unlocks (*Segment Tree*, *Binary Search on Answer*, *2D DP*), plus a scheduled Neon/Render cron pruning `is_demo=TRUE` accounts older than 24 hours.

8. **Android Companion Kickoff (`M0` Gate Ready)**
   - Begin **M0 → M1** from [DIA_ANDROID_INTEGRATION_BLUEPRINT.md](./DIA_ANDROID_INTEGRATION_BLUEPRINT.md): host `/.well-known/assetlinks.json` on Vercel, implement `POST /api/v1/oauth/mobile-exchange` (Chrome Custom Tabs PKCE), add `updated_after` + `ETag` delta sync endpoints, and bootstrap the Kotlin + Jetpack Compose + Material 3 repository.
