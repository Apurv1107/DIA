# DIA Android Application Integration Blueprint (Post-Web Phase)

> **Phase Scope:** Designed explicitly for execution **after** the P0/P1 web & FastAPI readiness improvements in [DIA_COMPREHENSIVE_AUDIT_AND_RECOMMENDATIONS.md](./DIA_COMPREHENSIVE_AUDIT_AND_RECOMMENDATIONS.md) are completed.  
> **Backend Target:** `https://dia-api-7lpq.onrender.com` (FastAPI `/api/v1` + versioned mobile extensions `/api/v2` or additive `/api/v1` contracts)  
> **Web Parity Target:** `https://dia-three-gray.vercel.app` (Shared Neon PostgreSQL data model, OAuth identities, 3 DIA themes, Blurred 3-Stage Solutions, Interactive VisualTrace, `DIA Pulse` Audio, Spaced Repetition, & Multi-Language Practice)

---

## 1. Web-First Readiness Gate (Prerequisites Before Starting Android)

Do **not** begin native Android sprint work until these foundational backend & compliance gates from the web audit are merged to `main`:

1. **All P0 Security Fixes Complete:** Cross-tenant IDOR fix (`routes.py`), Cloudflare/trusted-proxy rate limiting + `CORSMiddleware` ordering, and `/testing/randomized` memory-DoS bounds.
2. **Refresh Token Session Architecture Live:** Short-lived (`15m`) access JWT + rotating `30d` refresh token (`POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout` revocation) so mobile devices do not rely on unrevocable 7-day tokens.
3. **Production Docs Disabled & Structured Errors Enabled:** `/docs` & `/openapi.json` disabled on production; consistent `{error_code, detail, request_id}` JSON schema across all endpoints.
4. **Data Protection & Deletion Compliance Live:** `GET /api/v1/auth/export`, `DELETE /api/v1/auth/me`, and hosted `/privacy` & `/terms` URLs (mandatory for Google Play review).
5. **Render Always-On Hosting:** Upgrade Render backend from Free sleep tier to Always-On instance (or configured keep-warm) so background WorkManager sync and push-triggered problem pre-fetching do not time out on 30s cold boots.

---

## 2. Recommended Mobile Architecture & Tech Stack

### 2.1 Framework Selection

| Option | Verdict | Rationale for DIA |
| :--- | :--- | :--- |
| **Kotlin + Jetpack Compose + Material 3 (Clean Architecture / MVI)** ⭐ | **Recommended** | Best native performance for smooth 60fps custom Canvas algorithm visualizers, zero-jank code editor typing (`Sora Editor`), native `Media3`/`ExoPlayer` lock-screen audio for `DIA Pulse`, Android `Keystore` + Biometrics, WorkManager offline sync, and direct `ACTION_SEND` Share-Sheet problem imports. |
| React Native (Expo) | Runner-Up | Faster code sharing of TypeScript types (`codeRunner.ts`), but code editor UX, custom Canvas gesture/pan visualizers, and background audio/WorkManager bridges add native-module friction. |
| Kotlin Multiplatform (KMP) + Compose UI | Future Option | Good if iOS is added immediately after Android, sharing `core:network`, `core:model`, and SM-2/FSRS scheduler logic in Kotlin. |

### 2.2 Modular Android Project Structure (`DIA-Android`)

```mermaid
flowchart TD
    UI["Compose UI Layer (Rust Arena / Oxide Vellum / Rose Pine M3 Themes)"]
    VM["MVI ViewModels + StateFlow"]
    USE["Domain UseCases (Import, Analyze, Review, Visualize, Practice)"]
    REPO["Offline-First Repositories"]
    ROOM["Room SQLite + EncryptedSharedPreferences"]
    NET["OkHttp + Retrofit + SSE Client + Keystore Authenticator"]
    WORK["WorkManager (Offline Sync + Audio Pre-Cache)"]
    MEDIA["Media3 Foreground Service (DIA Pulse Lock-Screen Player)"]
    API["FastAPI Backend (dia-api-7lpq.onrender.com)"]

    UI --> VM --> USE --> REPO
    REPO --> ROOM
    REPO --> NET --> API
    WORK --> REPO
    MEDIA --> ROOM
```

- **DI & Concurrency:** `Hilt` + Kotlin `Coroutines` / `Flow`
- **Networking & Serialization:** `OkHttp 4` + `Retrofit 2` + `Kotlinx Serialization` (`ignoreUnknownKeys = true`) + `okhttp-sse`
- **Local Persistence:** `Room` (problems, analyses, solutions, visual traces, queued learning records) + `AndroidX Security Crypto` / Tink + Keystore for tokens
- **Code Editor:** `Rosemoe Sora Editor` (`io.github.Rosemoe.sora-editor:editor` + TextMate grammar bundles matching DIA's 3 themes)
- **Audio Engine:** `AndroidX Media3` (`ExoPlayer` + `MediaSessionService`) with lock-screen controls and playback speed (`1x`, `1.25x`, `1.5x`, `2x`)
- **Push Notifications:** `Firebase Cloud Messaging (FCM)` + `WorkManager` local scheduling fallback

---

## 3. Backend & API Readiness Requirements

DIA's existing `/api/v1` REST API (`routes.py`, `auth_routes.py`, `oauth_routes.py`, `platform_routes.py`, `ingestion/router.py`) is well-structured, cleanly JSON-typed, and already covers most core workflows. Add the following mobile-friendly upgrades:

| Requirement | Current State | Mobile-Ready Upgrade |
| :--- | :--- | :--- |
| **Token Lifecycle** | Single 7-day Bearer JWT (`dia_token`) | Keep `Authorization: Bearer <access_15m>` for mobile headers (instead of cookies), plus JSON `refresh_token` returned from `/auth/login`, `/auth/register`, `/oauth/*/callback` and rotated via `POST /api/v1/auth/refresh` (with `device_id`, `platform="android"`). |
| **Long-Running AI Pipelines** | Blocking synchronous POST (`/analyze-full`, `/visualize`, `/audio-explainer`) — risks mobile timeout on poor 4G/5G | Add **Server-Sent Events (`SSE`) streaming** or **async Job ID (`202 Accepted` + `GET /api/v1/jobs/{job_id}`)** showing step-by-step progress (`Analyzer → Pattern → Brute/Better/Optimal → Complexity → Explainer`). |
| **Delta & Cursor Sync** | Offset pagination (`skip`, `limit`), no `updated_since` filter | Add `updated_after=<ISO8601>` + cursor pagination + `ETag` / `If-None-Match` (`304 Not Modified`) on `GET /api/v1/problems` and `/revisions` to cut mobile bandwidth by ~80%. |
| **Compact Mobile List DTOs** | `GET /api/v1/problems` returns full `description` markdown for all 50 rows | Add `?fields=summary` query param returning lightweight cards (`id`, `title`, `platform`, `difficulty`, `tags`, `rating`, `updated_at`) for smooth scrolling feeds. |
| **Idempotent Offline Writes** | Upsert exists for `learning-records`, not for `problems` or `solutions` | Support `Idempotency-Key` UUID header (24h cache in Redis) on `POST /problems`, `POST /solutions`, `POST /learning-records` so WorkManager retries never create duplicates. |
| **Remote Config / App Versioning** | No mobile version metadata endpoint | Add public `GET /api/v1/meta/mobile-config` returning `min_supported_version_code`, `latest_version_code`, `feature_flags`, and `tts_cdn_ttl_hours`. |
| **Push Device Registry** | None | Add `POST /api/v1/notifications/devices` and `DELETE /api/v1/notifications/devices/{token}` backed by `device_tokens` table. |

---

## 4. Authentication, OAuth & Security Alignment on Android

### 4.1 Auth & Token Storage
1. **No `SharedPreferences` Plaintext Tokens:** Store `access_token` in RAM (`SessionManager`) and encrypt the 30-day `refresh_token` inside `DataStore` backed by **Android Keystore AES-256-GCM (`Tink`)**.
2. **Thread-Safe Token Refresh (`OkHttp Authenticator`):** Intercept `401 Unauthorized` responses with a `Mutex`-guarded single-flight call to `POST /api/v1/auth/refresh`, automatically replaying failed requests once without forcing sign-out on brief network drops.
3. **Optional Biometric Lock:** Gate revealing stored session / opening the Recruiter Portfolio admin settings behind `BiometricPrompt` (Class 3 biometric / device PIN fallback) if user enables Quick Lock.

### 4.2 OAuth 2.0 Parity (Google, GitHub, Codeforces — Zero WebViews!)
Google blocks OAuth inside embedded `WebView` components (`disallowed_useragent`). Align mobile OAuth cleanly with `apps/api/app/api/oauth_routes.py`:
1. Add `?client=android&code_challenge=<S256>&code_challenge_method=S256` support to `GET /api/v1/oauth/{provider}/url`.
2. Android opens the URL in **Chrome Custom Tabs** (`androidx.browser.customtabs`).
3. On callback (`oauth_provider_callback`), when `state.client == "android"`, backend issues a **one-time 60-second authorization code** (never a raw JWT in the URI!) and redirects to verified **Android App Link**: `https://dia-three-gray.vercel.app/oauth/app-callback?code=...`.
4. Android captures the App Link cleanly via `/.well-known/assetlinks.json` hosted on `dia-three-gray.vercel.app` and exchanges `(code, code_verifier)` via `POST /api/v1/oauth/mobile-exchange` for `(access_token, refresh_token)`.
5. Optionally complement Google web OAuth with native **Android Credential Manager** (`Sign in with Google`) verified server-side via Google's `id_token` verifier.

### 4.3 Android-Specific App Hardening
- **Network Security Config (`network_security_config.xml`):** Disable `cleartextTrafficPermitted` strictly (`false` in release builds); optionally pin Cloudflare / Render / Vercel root CA SPKI backup pins with remote kill-switch fallback.
- **Play Integrity API:** Verify app authenticity when requesting high-cost LLM analysis runs or creating ephemeral demo accounts to stop automated API scraping from modified APKs.
- **No Sensitive Cache Leaks:** Clear Glide/Coil caches and `Room` encrypted tables on Sign Out; tag editor code buffers cleanly and exclude `.dia_tmp` from Android Auto Backup (`allowBackup="false"` or custom `data_extraction_rules.xml`).

---

## 5. Offline-First & Caching Strategy (Commute-Ready Study)

A primary value proposition of DIA on mobile is **studying on the go** (subway/commute listening to `DIA Pulse`, reviewing blurred solutions, clearing spaced-repetition cards):

1. **Local Room Schema:** Mirror `ProblemEntity`, `AnalysisEntity`, `SolutionEntity`, `VisualTraceEntity`, `LearningRecordEntity`, `CachedAudioEntity`, and `PendingMutationEntity`.
2. **"Download Study Pack" Toggle:** Allow pinning a Problem (or entire Due Revisions queue) for offline access—downloading JSON analysis, visual trace frames, and caching `DIA Pulse` `.mp3` audio inside `context.filesDir/dia_audio/`.
3. **Optimistic Writes + `WorkManager` Sync Queue:**
   - Rating confidence (`1–5`), marking `needs_revision`, revealing hints (`hint_count`), and saving notes write immediately to Room (`syncStatus = PENDING`) and enqueue a `Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED)` WorkManager task.
   - Server resolves timestamps via `last_updated_at` (`Idempotency-Key` protects against duplicate submissions).
4. **Cache Eviction:** Cap offline audio cache (`250 MB` LRU) with a Storage Usage bar inside Mobile Settings.

---

## 6. Mobile-First DSA Code, Visualizer & Audio UX

### 6.1 Visual & Theme Parity
Map DIA's 3 signature web themes (`ThemeProvider.tsx`) directly to **Material 3 `ColorScheme`** palettes:
- **`Rust Arena`** *(Dark Obsidian `#0B0B0F` + Warm Copper `#EA580C` / `#C2410C` + Emerald `#10B981`)*
- **`Oxide Vellum`** *(Archival Cream `#FBF8F3` + Burnt Rust + Deep Pine)*
- **`Rosé'n Pine`** *(Velvet Noir `#0B080F` + Sakura Pink `#FF6BA9` + Pine Mint `#6EE7B7`)*

### 6.2 Core Mobile Workflows

| Mobile Feature | UX & Technical Implementation |
| :--- | :--- |
| **1. Blurred 3-Stage Solution Reader** | Sticky horizontal pills (`Brute Force` → `Better` → `Optimal`) + language chips (`Python` / `C++` / `Rust`). Tap-and-hold or tap **"Unlock Stage"** to remove `Modifier.blur(12.dp)` with haptic feedback, auto-re-blurring on screen lock if configured. |
| **2. Touch-First Interactive Visualizers** | Native Jetpack Compose `Canvas` supporting **2-finger pinch-zoom & pan** for Graphs/Trees/2D DP grids (`visual_trace_generator.py` JSON frames), tap-any-node inspection sheet, scrubber slider, and quiz checkpoint modal bottom sheets. |
| **3. Mobile-Friendly Code Editor + Symbol Bar** | Embed `Sora Editor` with a **pinned custom keyboard accessory bar** above IME featuring 1-tap DSA symbols (`{ }`, `[ ]`, `( )`, `->`, `::`, `<=`, `!=`, `;`, `Tab`, `Undo`) so writing C++/Python/Rust on a phone keyboard isn't painful. |
| **4. Mobile 3-Tier Code Execution** | Mobile browsers/Android devices lack local `g++`/`rustc` desktop compilers. Route mobile execution via: **(a)** Built-in **quickJS / JS-in-WebView** worker for JS/TS/GDScript, **(b)** optional embedded **Chaquopy** or on-device Pyodide WebView for offline Python, and **(c)** **Render/Serverless Isolated Docker Sandbox (`POST /api/v1/execute`)** for C++/C/Rust/Java/Go (re-enabling `execution/router.py` behind authenticated per-user quotas once scaled off free tier!). |
| **5. Background `DIA Pulse` Audio Coach** | Use `Media3 MediaSessionService` + `AudioFocus` ducking so Alex & Maya's dialogue continues seamlessly with the screen locked, over Bluetooth headphones, or via Android Auto while commuting—synced interactively when the app is foregrounded. |
| **6. Android Share-Sheet 1-Tap Import (`ACTION_SEND`)** | Register `<intent-filter>` for `text/plain` URLs (`leetcode.com`, `codeforces.com`, `codechef.com`, `geeksforgeeks.org`). When a user reads a problem in Chrome Mobile and hits **Share → DIA**, Android deep-links directly into `/problems/new` pre-filled with that URL! |
| **7. Explore / Unauthenticated Mode** | Ship the bundled `/explore` static 15–20 Pattern Walkthrough JSON inside APK `assets/` so even new unauthenticated installs work offline in 0ms! |

---

## 7. Push Notifications & Spaced-Repetition Retention (FCM)

1. **Notification Channels (Android 8+):**
   - `dia_revisions` *(High priority)* — Morning spaced-repetition reminders (*"3 DP & Two-Pointer cards due today — review in 5 min"*).
   - `dia_analysis_ready` *(Default)* — Alerts when a long-running AI `analyze-full` or `DIA Pulse` job finishes in background.
   - `dia_ac_verified` *(Low)* — Confirmation when external judge AC sync verifies a submission.
2. **Respectful Controls:** In-app Quiet Hours picker, opt-in `POST_NOTIFICATIONS` permission rationale (Android 13+ asked only *after* first problem save or confidence rating, never on first launch), and 1-tap **"Snooze 1 Day"** action directly inside notification buttons.

---

## 8. Google Play Store Compliance & Telemetry

1. **Google Play Data Safety Form Alignment:** Accurately declare Account Info (`email`, `name`), App Activity (problems, learning progress, user code drafts), Crash Logs/Diagnostics (if Crashlytics enabled), Encryption in Transit (TLS), and **Data Deletion Request Link**.
2. **Mandatory In-App + Web Account Deletion:** Google Play requires an in-app Delete Account screen AND an external web deletion link (`/account/delete` calling `DELETE /api/v1/auth/me`), permanently purging Postgres rows within 30 days.
3. **Observability & App Quality:** Enable `R8` shrinking + resource obfuscation, Play App Signing, **Firebase Crashlytics** (PII-scrubbed breadcrumbs), and OkHttp network latency tracking against Render endpoints (`api_p95_ms`).

---

## 9. Phased Android Rollout Plan (Post-Web Completion)

| Phase | Milestone Name | Scope & Deliverables | Exit Criteria |
| :--- | :--- | :--- | :--- |
| **M0** | **Backend & Web Gate Verification** | Confirm P0/P1 web security fixes live, refresh-token `/auth/refresh` + `/oauth/mobile-exchange` + SSE/job endpoints live, `assetlinks.json` hosted on Vercel. | All API integration tests green; Postman/Pytest mobile auth & ETag suite passing against staging/prod. |
| **M1** | **Foundation, Auth & Read-Only Study Companion** | Kotlin/Compose app shell, 3 DIA Material 3 themes, Custom Tabs OAuth + email login + Keystore refresh, Offline Room sync for `/dashboard`, `/problems`, Blurred 3-Stage Code Viewer, `/explore` guest pack. | Cold start `<1.5s`; offline reading of cached problems passes; 0 leaked tokens in memory/prefs audit. |
| **M2** | **Interactive Visualizers, `DIA Pulse` Audio & Share-Sheet** | Compose `Canvas` Visualizers (Array, Graph, Tree, 2D DP) with pinch/pan + Quiz checkpoints, `Media3` background `DIA Pulse` player, Android `ACTION_SEND` Share-Sheet import, Learning Tracker + Revisions queue (`WorkManager`). | Background audio survives screen lock & audio focus interruption cleanly; offline tracker mutations sync reliably when reconnected. |
| **M3** | **Mobile Code Editor & Remote Execution + FCM** | `Sora Editor` with DSA symbol bar + 9-language templates, `POST /api/v1/execute` & JS local runner integration, 5-rung Hint Ladder, FCM revision notifications. | 90%+ crash-free UI tests (`ComposeTestRule` + Robolectric/Espresso) on API 26–35 devices. |
| **M4** | **Closed Beta & Google Play Production Launch** | Play Store Internal Testing (20+ student/engineer testers), Play Integrity enforcement, Data Safety + Deletion verification, staged production rollout (`10% → 50% → 100%`). | Crash-free users `>= 99.5%`; `p95` screen render `<100ms`; Play Store policy review approved. |
