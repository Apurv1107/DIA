# Architectural Decisions Log

| # | Decision | Rationale | Status |
|---|----------|-----------|--------|
| AD-01 | Treat **DIA V2.0.md** as the authoritative architecture baseline | V2.0 supersedes V1.0; V1.0 is preserved for reference only | Approved |
| AD-02 | Monorepo with `apps/api/` (FastAPI) and `apps/web/` (Next.js) | Matches V2.0 target structure; clear frontend/backend separation | Approved |
| AD-03 | Supabase PostgreSQL + Supabase Auth + RLS | Mandated by V2.0; provides auth, persistence, and row-level security | Approved |
| AD-04 | Backend on Railway, frontend on Vercel | Mandated by V2.0 deployment architecture | Approved |
| AD-05 | AI provider abstraction with Groq primary, Gemini/OpenRouter fallback | V2.0 requires interchangeable, zero-mandatory-paid-provider AI | Approved |
| AD-06 | Local SLM inference deferred | V2.0 explicitly defers local inference | Approved |
| AD-13 | Groq default model: `qwen/qwen3.8-27b` | Selected based on actual availability via Groq models API (not hardcoded assumption) | Approved |
| AD-14 | JSON schema-based structured output via `response_format: json_object` | Groq and OpenRouter support OpenAI-compatible JSON mode; Gemini uses `responseMimeType: application/json` | Approved |
| AD-15 | Agent orchestration via single `OrchestrationService` (modular monolith) | V2.0: logical modules coordinated by one service, not separate microservices | Approved |
| AD-16 | Supabase client lazy-initialized via `getSupabase()` | Avoids SSR/prerendering failures during Next.js build when env vars are placeholders | Approved |
| AD-17 | All frontend pages use `force-dynamic` | Prevents static generation errors during build; pages render on demand | Approved |
| AD-18 | Backend analytics endpoints (`/analytics`, `/analytics/patterns`, `/analytics/progress`) | Provide aggregated stats for frontend dashboard | Approved |
| AD-19 | Frontend analytics page | Displays overview stats, difficulty/platform/approach distribution, pattern proficiency, progress chart | Approved |
| AD-20 | Remote code execution sandbox via Docker CLI | Docker containers with network isolation, CPU/memory limits, read-only FS, non-root user, temp dirs. Never executes inside FastAPI process. | Approved |
| AD-21 | Platform URL ingestion via public page fetch | LeetCode (GraphQL) and CodeChef (HTML parsing). Manual import remains fallback. Respects platform ToS — public data only. | Approved |
| AD-22 | Advanced testing: boundary, randomized, differential | Boundary values, randomized inputs within constraints, differential comparison of implementations. Test data never executed in API process. | Approved |
| AD-23 | Multi-agent collaboration via OrchestrationContext | Shared context between agents, conditional workflows (skip agents), feedback loops (retry on low confidence), agent-to-agent hints. | Approved |
| AD-24 | Local SLM inference | Skipped — not needed for MVP. Deferred to future architecture evolution. | Approved |
| AD-25 | Client-side rate limiting on auth forms | 5 attempts per minute per provider (signin/signup). Prevents rate limit exhaustion during development and production. Error messages show remaining wait time. | Approved |
| AD-26 | Custom JWT authentication replaces Supabase Auth | Eliminates external auth rate limits; FastAPI issues HS256 JWTs and hashes passwords with bcrypt in `profiles` table. | Approved |
| AD-27 | Neon Serverless PostgreSQL replaces Supabase PostgreSQL | Zero-maintenance managed PostgreSQL with free tier that scales to zero without permanent 7-day project pausing; uses standard `DATABASE_URL`. | Approved |
| AD-07 | Remote code execution deferred to a future sandbox module | V2.0 excludes execution from MVP; never execute generated code in the API process | Approved |
| AD-08 | Modular monolith backend (not microservices) | V2.0: one FastAPI app, separated internal modules, future-extractable | Approved |
| AD-09 | Versioned REST API (`/api/v1/...`) | V2.0 specifies versioned endpoints; V1.0 used unversioned | Approved |
| AD-10 | SQL migrations via Supabase migrations (not Alembic) | V2.0 specifies Supabase migrations; V1.0 mentioned Alembic | Approved |
| AD-11 | No production credentials committed | `.env.example` used; real values injected at deploy time | Approved |
| AD-12 | Auth JWT verified on backend; service-role key never in frontend | V2.0 security requirement | Approved |

## Justified Deviations from V2.0

None recorded at Phase 0.

## Pending Decisions

- Exact Groq model ID (pending API availability verification)
- Exact Gemini/OpenRouter fallback model IDs
- Supabase project reference ID
