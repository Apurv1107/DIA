# DIA — DSA Intelligence Agent

DIA (DSA Intelligence Agent) is an AI-powered Data Structures and Algorithms problem analysis and learning platform. It helps developers understand programming problems, identify algorithmic patterns, develop progressively optimized solutions, and learn the reasoning behind those solutions.

## Features

- User registration and authentication (Supabase Auth)
- Persistent problem storage (Supabase PostgreSQL)
- Manual problem statement ingestion
- Supported problem URL ingestion
- AI-powered problem analysis
- DSA pattern identification
- Brute-force, optimized, and optimal solution generation
- Python and C++ code generation
- Time and space complexity analysis
- Step-by-step algorithm explanations and dry-run explanations
- Edge-case identification
- Real-world engineering applications
- Persistent AI analysis history
- Learning progress tracking
- Basic analytics dashboard

## Technology Stack

| Layer | Technology | Deployment |
|---|---|---|
| Frontend | Next.js + React + TypeScript + Tailwind CSS | Vercel |
| Backend | Python + FastAPI + Pydantic + SQLAlchemy | Railway |
| Database | Supabase PostgreSQL + Supabase Auth + RLS | Supabase |
| AI Runtime | Interchangeable provider abstraction (Groq primary; Gemini / OpenRouter fallback) | Hosted free-tier inference |

## Architecture

DIA uses a modular monolithic backend: one FastAPI application with clearly separated internal modules (API, agents, providers, services, schemas, models, database, core) and one persistent Supabase PostgreSQL database.

The AI agent orchestration coordinates logical modules: Problem Analyzer, Pattern Detector, Solution Generator, Complexity Analyzer, Explanation Generator, and Learning Recommender — not separate microservices.

## Repository Structure

```text
DIA/
├── apps/
│   ├── api/              # FastAPI backend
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
│   │   ├── tests/
│   │   ├── Dockerfile
│   │   └── requirements.txt
│   │
│   └── web/              # Next.js frontend
│       ├── src/
│       │   ├── app/
│       │   ├── components/
│       │   ├── features/
│       │   ├── hooks/
│       │   ├── lib/
│       │   └── types/
│       └── package.json
│
├── supabase/
│   ├── migrations/
│   └── seed.sql
│
├── docs/
│   ├── HLD.md
│   ├── DECISIONS.md
│   ├── DEVELOPMENT_PLAN.md
│   ├── DIA-V1.0.md       # Original design document (preserved)
│   └── DIA-V2.0.md       # Approved architecture baseline (preserved)
│
├── scripts/
├── .github/
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

## Local Installation

### Prerequisites

- Python 3.11+
- Node.js 18+
- A Supabase project (PostgreSQL + Auth)
- At least one AI provider API key (Groq, Gemini, or OpenRouter)

### Backend

```bash
cd apps/api
cp ../../.env.example .env
# Fill in your Supabase and AI provider credentials in .env
pip install -r requirements.txt
uvicorn app.main:app --reload
```

The health-check endpoint is available at `GET http://localhost:8000/health`.

### Frontend

```bash
cd apps/web
npm install
cp ../../.env.example .env.local  # adjust as needed
npm run dev
```

### Environment Variables

Backend (`apps/api/.env`):

```text
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_DB_URL=
GROQ_API_KEY=
GEMINI_API_KEY=
OPENROUTER_API_KEY=
LLM_PRIMARY_PROVIDER=groq
LLM_FALLBACK_PROVIDER=gemini
CORS_ORIGINS=http://localhost:3000
```

Frontend (`apps/web/.env.local`):

```text
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_API_URL=http://localhost:8000
```

Never commit real credentials. Use `.env.example` as the template.

## Deployment

### Backend — Railway

1. Push the repository to GitHub.
2. Connect the GitHub repo to a Railway project, selecting the `apps/api` directory.
3. Add the backend environment variables in the Railway dashboard.
4. Deploy.

### Frontend — Vercel

1. Connect the GitHub repo to Vercel, selecting the `apps/web` directory.
2. Add the frontend environment variables in the Vercel dashboard.
3. Deploy.

### Database — Supabase

1. Create a Supabase project.
2. Run the migrations in `supabase/migrations/` against the project database.
3. Configure Row Level Security (RLS) policies.
4. Copy the project URL, anon key, and service-role key into the backend environment variables.

## Documentation

- `docs/HLD.md` — Approved high-level design (V2.0 architecture baseline)
- `docs/DECISIONS.md` — Architectural decisions and justified deviations
- `docs/DEVELOPMENT_PLAN.md` — Phase checklist
- `docs/DIA-V1.0.md` — Original design document (preserved, unmodified)
- `docs/DIA-V2.0.md` — Approved architecture baseline (preserved, unmodified)

## Security

- Authentication JWTs are verified on the backend.
- User-level data isolation is enforced via Supabase Row Level Security.
- The Supabase service-role key never reaches the frontend.
- Generated code is never executed inside the FastAPI process (remote execution is deferred to a future sandbox module).

## License

MIT