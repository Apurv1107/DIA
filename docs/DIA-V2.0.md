# DIA — DSA Intelligence Agent
## High-Level Design Document (HLD)

| Document Information | Details |
|---|---|
| Project Name | DIA — DSA Intelligence Agent |
| Document Version | 2.0 |
| Status | Approved Architecture Baseline |
| Development Target | 72 Hours |
| Development Method | Agentic Coding |
| Project Type | AI-powered DSA Learning Platform |
| Primary Languages | Python, C++ |
| Deployment | Cloud-based |
| Development Environment | Existing low-spec laptop |

---

# 1. Project Overview

## 1.1 Introduction

DIA (DSA Intelligence Agent) is an AI-powered algorithmic problem-solving and learning platform designed to help developers understand, analyze, optimize and master Data Structures and Algorithms.

The platform will ingest programming problems from supported competitive programming platforms, analyze their requirements, identify algorithmic patterns, generate progressively optimized solutions, and produce detailed educational explanations.

DIA will maintain a persistent knowledge base of problems, solutions, algorithms, patterns and user learning history.

The system will use externally hosted free-tier AI inference providers instead of requiring local GPU resources.

## 1.2 Primary Vision

DIA is intended to become a personalized algorithmic intelligence platform that helps developers transition from understanding individual programming problems to recognizing reusable algorithmic patterns and applying them to real-world software engineering challenges.

## 1.3 Core Objectives

1. Automate problem analysis and algorithmic classification.
2. Generate brute-force, optimized and optimal approaches.
3. Explain the reasoning behind algorithmic improvements.
4. Support Python and C++ implementations.
5. Validate generated solutions through independent testing.
6. Maintain persistent problem and solution records.
7. Track individual DSA learning progress.
8. Connect algorithmic concepts to practical engineering applications.
9. Provide an interactive web-based learning environment.
10. Operate within a minimal or zero API spending target.

---

# 2. Product Scope

## 2.1 MVP Features

The initial release will include:

| Module | Functionality | Priority |
|---|---|---|
| Authentication | User registration and login | Critical |
| Problem Management | Import, store and retrieve problems | Critical |
| AI Analyzer | Understand problem requirements | Critical |
| Pattern Detection | Identify DSA patterns | Critical |
| Solution Generator | Generate multiple approaches | Critical |
| Complexity Analyzer | Analyze time and space complexity | Critical |
| Explanation Engine | Dry runs and detailed reasoning | Critical |
| Persistent Storage | Save analyses and solutions | Critical |
| Learning Tracker | Track actual learning progress | High |
| Dashboard | Display problems and progress | High |
| Analytics | Display learning statistics | High |
| Code Execution | Isolated execution and testing | Deferred |
| Platform Integration | Supported LeetCode and CodeChef ingestion | High |

## 2.2 Explicitly Excluded from Initial MVP

To protect the three-day deadline, the following will not be required for the initial release:

- Locally hosted LLMs.
- GPU-based inference.
- Complex multi-agent orchestration.
- Production-grade knowledge graph databases.
- Autonomous account submissions.
- Unrestricted remote code execution.
- Advanced randomized testing infrastructure.
- Voice-based interactions.

These features can be introduced after the MVP is deployed.

---

# 3. Technology Stack

## 3.1 Frontend

**Framework:** Next.js + React + TypeScript

**Styling:** Tailwind CSS

**Deployment:** Vercel

Responsibilities:

- User authentication interface.
- Problem management.
- AI analysis visualization.
- Solution comparison.
- Code presentation.
- Learning dashboard.
- Analytics and revision tracking.

## 3.2 Backend

**Framework:** Python + FastAPI

**Deployment:** Railway

Responsibilities:

- API management.
- Authentication verification.
- Agent orchestration.
- LLM provider integration.
- Problem analysis.
- Solution generation.
- Complexity analysis.
- Database operations.
- Learning progress management.

## 3.3 Database and Authentication

**Provider:** Supabase

**Database:** PostgreSQL

**Authentication:** Supabase Auth

Responsibilities:

- Persistent storage.
- User authentication.
- User-level data isolation.
- Problem and solution storage.
- Analysis history.
- Learning records.
- Agent execution history.

Supabase will be the authoritative persistence layer.

## 3.4 AI Infrastructure

DIA will use hosted inference through free-tier or otherwise zero-cost model access.

Initial provider candidates:

- Groq.
- Google AI Studio.
- OpenRouter free model routes.

The actual models will be selected based on availability, coding performance, structured output reliability and free-tier limits.

### AI Architecture Principles

1. No mandatory paid API dependency.
2. No local inference requirement.
3. Provider-independent implementation.
4. Structured AI outputs.
5. Configurable fallback providers.
6. Persistent analysis caching.
7. Token and request usage monitoring.

Free-tier availability is subject to provider quotas, eligibility and policy changes. DIA must gracefully handle provider outages and rate limits.

## 3.5 Development Infrastructure

| Technology | Purpose |
|---|---|
| Git | Version control |
| GitHub | Source repository |
| Docker | Backend packaging and future execution isolation |
| SQLAlchemy | Database ORM |
| Pydantic | Schema validation |
| Pytest | Backend testing |
| Supabase Migrations | Database versioning |

---

# 4. High-Level System Architecture

## 4.1 Architecture Diagram

```text
                     USER
                       |
                       v
              NEXT.JS WEB APPLICATION
                     VERCEL
                       |
                       |
               SUPABASE AUTH
               Authentication
                       |
                       v
               FASTAPI BACKEND
                   RAILWAY
                       |
           +-----------+-----------+
           |           |           |
           v           v           v
       PROBLEM      AI AGENT    LEARNING
      MANAGEMENT   ORCHESTRATOR  ENGINE
           |           |
           |      +----+-----+
           |      |          |
           |      v          v
           |   ANALYZER   SOLVER
           |      |          |
           |      v          v
           |   PATTERN   COMPLEXITY
           |  DETECTOR   ANALYZER
           |      |          |
           |      +----+-----+
           |           |
           |           v
           |     EXPLANATION
           |       ENGINE
           |           |
           +-----+-----+
                 |
                 v
           SUPABASE POSTGRES
           PERSISTENT STORAGE
```

## 4.2 Architectural Style

DIA will initially use a modular monolithic backend.

This means:

- One FastAPI application.
- Clearly separated internal modules.
- One shared orchestration layer.
- One persistent database.
- External AI providers accessed through adapters.

Microservices are unnecessary for the initial scale and deadline.

The architecture must allow future extraction of code execution, background processing and specialized agents without requiring a complete rewrite.

---

# 5. Core System Components

## 5.1 Frontend Application

The frontend is responsible for user interaction and data visualization.

Major interfaces:

1. Dashboard.
2. Problem Explorer.
3. Problem Analysis.
4. Solution Comparison.
5. DSA Pattern Library.
6. Learning History.
7. Revision Manager.
8. Settings.

The frontend will communicate with the backend through authenticated REST APIs.

Supabase Auth will handle identity management. The frontend will obtain authentication tokens and send them to the backend.

## 5.2 Authentication Layer

Supabase Auth will manage:

- User registration.
- Login.
- Session management.
- Token refresh.
- Logout.

The FastAPI backend will validate incoming JWTs and derive the authenticated user identity.

Every user-owned database operation must verify ownership.

PostgreSQL Row Level Security will provide an additional data protection layer.

The Supabase service-role key must never be exposed to the browser.

## 5.3 Problem Management Module

Responsibilities:

- Accept manually supplied problem statements.
- Accept supported platform URLs.
- Normalize problem information.
- Extract metadata.
- Detect duplicates.
- Store problem records.

Normalized problem structure:

```json
{
  "title": "Two Sum",
  "platform": "leetcode",
  "problem_url": "https://example.com/problem",
  "description": "Problem description",
  "difficulty": "easy",
  "constraints": [],
  "examples": [],
  "tags": []
}
```

Platform ingestion must use permitted interfaces and respect applicable platform restrictions.

Manual problem entry will remain available as a fallback.

## 5.4 AI Agent Orchestration Module

This is the central intelligence component.

It will coordinate specialized logical agents.

### Agent 1: Problem Analyzer

Extracts:

- Problem objective.
- Input and output requirements.
- Constraints.
- Edge cases.
- Important observations.

### Agent 2: Pattern Detector

Identifies:

- Primary DSA pattern.
- Secondary patterns.
- Candidate data structures.
- Relevant algorithms.

### Agent 3: Solution Generator

Generates:

- Brute-force approach.
- Optimized approach.
- Optimal approach where applicable.

### Agent 4: Complexity Analyzer

Evaluates:

- Time complexity.
- Space complexity.
- Bottlenecks.
- Input constraint compatibility.

### Agent 5: Explanation Generator

Produces:

- Algorithm explanation.
- Step-by-step dry run.
- Correctness reasoning.
- Optimization explanation.
- Real-world applications.

### Agent 6: Learning Recommender

Uses the user's learning history to recommend:

- Related problems.
- Weak patterns.
- Revision tasks.
- Next learning objectives.

For the MVP, these are logical modules coordinated by one Python orchestration service, not six separately deployed AI services.

## 5.5 AI Provider Abstraction

DIA must not depend on one AI provider.

Proposed interface:

```python
class LLMProvider:

    async def generate(
        self,
        prompt: str,
        schema: dict
    ):
        raise NotImplementedError
```

Provider implementations:

```text
providers/
    base.py
    groq.py
    gemini.py
    openrouter.py
```

The application will select a provider through configuration.

A provider failure should trigger a controlled fallback where available.

If every provider is unavailable, DIA must preserve existing data and return a clear service-unavailable response.

## 5.6 Solution Verification Module

The AI-generated solution must not be treated as correct merely because it was successfully generated.

The verification architecture will eventually support:

- Sample test execution.
- Boundary testing.
- Randomized test generation.
- Differential testing.
- Compilation verification.
- Runtime analysis.

For the initial MVP, correctness explanations and test generation can be implemented before remote code execution.

Generated source code must not be executed directly inside the Railway API process.

A dedicated isolated execution environment is required before offering arbitrary code execution.

---

# 6. Persistent Database Architecture

Supabase PostgreSQL will maintain the long-term state of DIA.

## 6.1 Core Database Tables

| Table | Responsibility |
|---|---|
| profiles | User profile information |
| problems | Imported problem records |
| problem_analyses | AI-generated problem analysis |
| patterns | DSA pattern catalogue |
| problem_patterns | Problem-pattern associations |
| solutions | Generated solution approaches |
| test_cases | Problem test cases |
| execution_results | Execution and verification results |
| learning_records | Individual learning progress |
| agent_runs | AI execution history and usage |

## 6.2 Data Relationships

```text
PROFILES
   |
   +---- PROBLEMS
   |        |
   |        +---- PROBLEM_ANALYSES
   |        |
   |        +---- SOLUTIONS
   |        |
   |        +---- TEST_CASES
   |        |
   |        +---- PROBLEM_PATTERNS
   |
   +---- LEARNING_RECORDS
   |
   +---- AGENT_RUNS

PATTERNS
   |
   +---- PROBLEM_PATTERNS
```

## 6.3 Data Persistence Requirements

All important application state must be stored in PostgreSQL.

The following must survive application restarts and redeployments:

- Imported problems.
- AI analysis results.
- Generated solutions.
- Test case records.
- Learning history.
- User notes.
- Agent execution metadata.

AI-generated analysis should be cached using problem identity/version, model identifier and prompt version.

This avoids unnecessary inference requests and reduces free-tier consumption.

---

# 7. API Architecture

The backend will expose versioned REST endpoints.

## 7.1 Authentication and Health

```text
GET /health
GET /api/v1/me
```

## 7.2 Problem Management

```text
POST   /api/v1/problems
GET    /api/v1/problems
GET    /api/v1/problems/{id}
DELETE /api/v1/problems/{id}
```

## 7.3 AI Analysis

```text
POST /api/v1/problems/{id}/analyze
GET  /api/v1/problems/{id}/analysis
GET  /api/v1/problems/{id}/solutions
```

## 7.4 Learning Management

```text
POST /api/v1/learning-records
GET  /api/v1/learning-records
GET  /api/v1/revisions
```

## 7.5 Analytics

```text
GET /api/v1/analytics
GET /api/v1/analytics/patterns
GET /api/v1/analytics/progress
```

All endpoints will use validated request and response schemas.

---

# 8. Deployment Architecture

## 8.1 Frontend Deployment — Vercel

Repository directory:

```text
apps/web
```

Responsibilities:

- Host Next.js application.
- Provide frontend delivery.
- Manage public environment configuration.
- Communicate with Railway APIs.

Environment variables:

```text
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_API_URL=
```

Only public Supabase configuration belongs in frontend variables.

## 8.2 Backend Deployment — Railway

Repository directory:

```text
apps/api
```

Responsibilities:

- Host FastAPI.
- Run the agent orchestration service.
- Handle authenticated API requests.
- Communicate with AI providers.
- Connect to Supabase PostgreSQL.

Backend environment variables:

```text
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_DB_URL=

GROQ_API_KEY=
GEMINI_API_KEY=
OPENROUTER_API_KEY=

LLM_PRIMARY_PROVIDER=
LLM_FALLBACK_PROVIDER=
```

Unused provider credentials may be omitted.

All secrets must remain server-side.

## 8.3 Database Deployment — Supabase

Responsibilities:

- Persistent PostgreSQL.
- Authentication.
- Database access policies.
- Migrations.
- Backups according to the selected plan.

Railway's local filesystem must not be used for important persistent application data.

## 8.4 Deployment Relationship

```text
GITHUB REPOSITORY
        |
        +------------------+
        |                  |
        v                  v
     VERCEL             RAILWAY
    FRONTEND            BACKEND
        |                  |
        |                  |
        +------ API -------+
                           |
                           v
                       SUPABASE
                        DATABASE
```

---

# 9. Repository Structure

The application will use a monorepository.

```text
DIA/
│
├── apps/
│   │
│   ├── api/
│   │   ├── app/
│   │   │   ├── api/
│   │   │   ├── agents/
│   │   │   ├── providers/
│   │   │   ├── services/
│   │   │   ├── schemas/
│   │   │   ├── models/
│   │   │   ├── database/
│   │   │   ├── core/
│   │   │   └── main.py
│   │   │
│   │   ├── tests/
│   │   ├── Dockerfile
│   │   └── requirements.txt
│   │
│   └── web/
│       ├── src/
│       │   ├── app/
│       │   ├── components/
│       │   ├── features/
│       │   ├── hooks/
│       │   ├── lib/
│       │   └── types/
│       │
│       └── package.json
│
├── supabase/
│   ├── migrations/
│   └── seed.sql
│
├── docs/
│   ├── HLD.md
│   ├── SDD.md
│   ├── API.md
│   ├── DATABASE.md
│   └── DEVELOPMENT_PLAN.md
│
├── scripts/
│
├── .github/
│
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

---

# 10. Three-Day Development Strategy

The project will be developed through an intensive, checkpoint-based implementation sprint.

Agentic coding tools will perform the majority of repetitive implementation work, while architecture, security, integration and testing remain subject to explicit verification.

## DAY 1 — Foundation

**Objective:** Establish the persistent cloud backend.

### Phase 0: Environment and Repository
- Create GitHub repository.
- Initialize monorepo.
- Configure development environment.
- Prepare agentic coding instructions.
- Create documentation.

### Phase 1: Database
- Create Supabase project.
- Configure authentication.
- Implement PostgreSQL schema.
- Configure RLS.
- Create migrations.
- Verify database persistence.

### Phase 2: Backend
- Initialize FastAPI.
- Implement authentication verification.
- Implement problem CRUD.
- Implement database integration.
- Implement health checks.
- Deploy to Railway.

**Day 1 exit criteria:** A working authenticated API with persistent database access.

## DAY 2 — AI Intelligence

**Objective:** Implement the core DSA analysis engine.

### Phase 3: Provider Integration
- Implement provider abstraction.
- Configure primary free model.
- Configure fallback provider.
- Implement usage monitoring.
- Implement caching.

### Phase 4: Agent Implementation
- Problem analyzer.
- Pattern detector.
- Solution generator.
- Complexity analyzer.
- Explanation generator.
- Learning recommender.

### Phase 5: Integration
- Connect agents to API.
- Validate structured outputs.
- Persist analysis results.
- Test multiple algorithm categories.

**Day 2 exit criteria:** A problem can be submitted to DIA and a structured analysis with multiple solution approaches can be saved and retrieved.

## DAY 3 — Frontend and Deployment

**Objective:** Deliver the complete user-facing MVP.

### Phase 6: Frontend
- Initialize Next.js.
- Implement authentication.
- Build dashboard.
- Build problem explorer.
- Build analysis interface.
- Build solution comparison.
- Build learning tracker.

### Phase 7: Integration
- Connect frontend and backend.
- Implement authenticated API calls.
- Verify data persistence.
- Implement analytics.

### Phase 8: Deployment and Validation
- Deploy frontend to Vercel.
- Verify Railway backend.
- Verify Supabase integration.
- Test end-to-end workflows.
- Fix critical bugs.
- Publish documentation.

**Day 3 exit criteria:** A live web application with authentication, problem analysis, persistent history and learning tracking.

---

# 11. Agentic Development Methodology

The development process will use AI coding agents to accelerate implementation.

## 11.1 Agent Responsibilities

**Architecture Agent**
- Understands HLD.
- Reviews technical decisions.
- Plans implementation.

**Implementation Agent**
- Creates application modules.
- Writes API endpoints.
- Creates database migrations.
- Implements UI components.
- Writes tests.

**Review Agent**
- Checks implementation correctness.
- Reviews security.
- Identifies incomplete functionality.
- Verifies tests and integrations.

These responsibilities can be fulfilled by one coding agent operating in sequential roles.

## 11.2 Development Rules

1. Inspect before modifying.
2. Implement in small increments.
3. Avoid unnecessary abstractions.
4. Test every completed feature.
5. Never invent successful test results.
6. Preserve working functionality.
7. Maintain documentation.
8. Keep secrets out of Git.
9. Commit after verified milestones.
10. Do not declare a phase complete while critical failures remain.

## 11.3 Definition of Done

A feature is complete only when:

- Implementation exists.
- Required tests pass.
- Error handling exists.
- Database behavior is verified where applicable.
- Security implications are reviewed.
- Documentation is updated.

---

# 12. Security and Reliability

## 12.1 Authentication Security

- JWT verification on backend.
- User identity derived from verified tokens.
- User ownership checks.
- Row Level Security.
- No service-role credentials in frontend.

## 12.2 AI Security

- Treat AI output as untrusted.
- Validate structured responses.
- Do not execute generated code inside the API.
- Handle prompt injection from imported problem statements.
- Limit input and output token consumption.
- Enforce provider request limits.

## 12.3 Reliability

- Handle provider timeouts.
- Retry transient failures with bounded retries.
- Use controlled fallback providers.
- Persist completed analysis.
- Avoid duplicate analysis requests.
- Preserve user data during provider outages.

## 12.4 Code Execution Security

Remote execution is deferred until a separate sandbox is available.

Future execution infrastructure must enforce:
- Network isolation.
- CPU and memory restrictions.
- Execution timeouts.
- Filesystem restrictions.
- Non-root execution.
- Temporary execution environments.

---

# 13. Performance and Cost Strategy

DIA must remain usable on the developer's existing low-spec laptop.

Therefore:

- No local LLM inference during development.
- No local model downloads.
- No GPU dependency.
- Cloud-based AI inference.
- Lightweight frontend and backend.
- Efficient database queries.
- Cached AI results.

The target is zero AI API expenditure through available free tiers, not a guarantee of unlimited free inference.

If all free providers become unavailable, existing DIA records and learning functionality must remain accessible.

---

# 14. Future Architecture Evolution

After the initial MVP, DIA may evolve into a more advanced agentic system.

Potential additions:

1. Local SLM inference using Ollama.
2. Advanced code execution sandbox.
3. Background agent workers.
4. Multi-agent collaboration.
5. RAG-based algorithm knowledge retrieval.
6. Graph-based pattern relationships.
7. Adaptive learning recommendations.
8. Automated performance benchmarking.
9. Supported platform integrations.
10. Personalized mock interview system.

The architecture must support these additions without requiring a complete rewrite.

---

# 15. Final Architecture Decisions

| Area | Final Decision |
|---|---|
| Project Name | DIA |
| Project Category | AI DSA Learning Platform |
| Architecture | Modular Monolith |
| Frontend | Next.js + TypeScript |
| Frontend Hosting | Vercel |
| Backend | FastAPI + Python |
| Backend Hosting | Railway |
| Database | Supabase PostgreSQL |
| Authentication | Supabase Auth |
| AI Infrastructure | Hosted free-tier inference |
| Primary AI Candidate | Groq |
| Fallback Candidates | Gemini / OpenRouter |
| Local SLM | Deferred |
| Development Machine | Existing laptop |
| Languages Supported | Python and C++ |
| Repository | GitHub Monorepo |
| Development Approach | Agentic Coding |
| Initial Development Target | 72 Hours |

---

# 16. Final Project Vision

DIA is not intended to be another application that generates programming answers.

It is intended to be an intelligent algorithmic learning environment that understands programming problems, explains algorithmic reasoning, evaluates alternative approaches and maintains a persistent record of a developer's learning journey.

The long-term objective is to help developers develop independent problem-solving ability and apply algorithmic knowledge to practical software engineering.

**Build quickly. Verify thoroughly. Preserve everything. Improve continuously.**

---

**END OF DOCUMENT**

**Document:** DIA High-Level Design Document  
**Version:** 2.0  
**Next Milestone:** Phase 0 — Repository and Cloud Environment Setup
