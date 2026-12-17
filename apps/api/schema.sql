-- DIA Standard PostgreSQL Schema (Neon Serverless PostgreSQL)
-- Safe to run multiple times (idempotent)

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- profiles — User profile information (custom JWT auth)
-- ============================================
CREATE TABLE IF NOT EXISTS profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    full_name TEXT,
    avatar_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================
-- problems — Imported problem records
-- ============================================
CREATE TABLE IF NOT EXISTS problems (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    title VARCHAR(500) NOT NULL,
    platform VARCHAR(100),
    problem_url TEXT,
    description TEXT NOT NULL,
    difficulty VARCHAR(50),
    constraints JSONB DEFAULT '[]'::jsonb,
    examples JSONB DEFAULT '[]'::jsonb,
    tags JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_problems_user_id ON problems(user_id);
CREATE INDEX IF NOT EXISTS idx_problems_platform ON problems(platform);
CREATE INDEX IF NOT EXISTS idx_problems_difficulty ON problems(difficulty);
CREATE INDEX IF NOT EXISTS idx_problems_created_at ON problems(created_at);

-- ============================================
-- problem_analyses — AI-generated problem analysis
-- ============================================
CREATE TABLE IF NOT EXISTS problem_analyses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    problem_id UUID NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    analysis JSONB NOT NULL DEFAULT '{}'::jsonb,
    model VARCHAR(100),
    provider VARCHAR(100),
    prompt_version VARCHAR(50) DEFAULT 'v1',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_problem_analyses_problem_id ON problem_analyses(problem_id);
CREATE INDEX IF NOT EXISTS idx_problem_analyses_user_id ON problem_analyses(user_id);
CREATE INDEX IF NOT EXISTS idx_problem_analyses_created_at ON problem_analyses(created_at);

-- ============================================
-- patterns — DSA pattern catalogue
-- ============================================
CREATE TABLE IF NOT EXISTS patterns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(200) NOT NULL UNIQUE,
    description TEXT,
    category VARCHAR(100),
    prerequisites JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================
-- problem_patterns — Problem-pattern associations
-- ============================================
CREATE TABLE IF NOT EXISTS problem_patterns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    problem_id UUID NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
    pattern_id UUID NOT NULL REFERENCES patterns(id) ON DELETE CASCADE,
    confidence_score NUMERIC(3, 2) DEFAULT 0.00 CHECK (confidence_score >= 0 AND confidence_score <= 1),
    reasoning TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (problem_id, pattern_id)
);

CREATE INDEX IF NOT EXISTS idx_problem_patterns_problem_id ON problem_patterns(problem_id);
CREATE INDEX IF NOT EXISTS idx_problem_patterns_pattern_id ON problem_patterns(pattern_id);

-- ============================================
-- solutions — Generated solution approaches
-- ============================================
CREATE TABLE IF NOT EXISTS solutions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    problem_id UUID NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    approach_type VARCHAR(50) NOT NULL,
    language VARCHAR(50) NOT NULL,
    source_code TEXT NOT NULL,
    explanation TEXT,
    time_complexity VARCHAR(100),
    space_complexity VARCHAR(100),
    correctness_notes TEXT,
    is_ai_generated BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_solutions_problem_id ON solutions(problem_id);
CREATE INDEX IF NOT EXISTS idx_solutions_user_id ON solutions(user_id);
CREATE INDEX IF NOT EXISTS idx_solutions_approach_type ON solutions(approach_type);
CREATE INDEX IF NOT EXISTS idx_solutions_language ON solutions(language);

-- ============================================
-- test_cases — Problem test cases
-- ============================================
CREATE TABLE IF NOT EXISTS test_cases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    problem_id UUID NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
    input_data TEXT NOT NULL,
    expected_output TEXT NOT NULL,
    test_type VARCHAR(50) DEFAULT 'sample',
    is_public_example BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_test_cases_problem_id ON test_cases(problem_id);

-- ============================================
-- execution_results — Execution and verification results
-- ============================================
CREATE TABLE IF NOT EXISTS execution_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    solution_id UUID REFERENCES solutions(id) ON DELETE SET NULL,
    test_case_id UUID REFERENCES test_cases(id) ON DELETE SET NULL,
    status VARCHAR(50) NOT NULL,
    execution_time INTEGER,
    memory_usage INTEGER,
    stdout TEXT,
    stderr TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_execution_results_solution_id ON execution_results(solution_id);
CREATE INDEX IF NOT EXISTS idx_execution_results_status ON execution_results(status);

-- ============================================
-- learning_records — Individual learning progress
-- ============================================
CREATE TABLE IF NOT EXISTS learning_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    problem_id UUID NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
    status VARCHAR(50) NOT NULL DEFAULT 'not_attempted',
    independent_attempt BOOLEAN NOT NULL DEFAULT false,
    hint_count INTEGER NOT NULL DEFAULT 0,
    user_notes TEXT,
    confidence_rating INTEGER CHECK (confidence_rating >= 1 AND confidence_rating <= 5),
    last_attempted_at TIMESTAMPTZ,
    next_revision_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_id, problem_id)
);

CREATE INDEX IF NOT EXISTS idx_learning_records_user_id ON learning_records(user_id);
CREATE INDEX IF NOT EXISTS idx_learning_records_status ON learning_records(status);
CREATE INDEX IF NOT EXISTS idx_learning_records_next_revision ON learning_records(next_revision_at);

-- ============================================
-- agent_runs — AI execution history and usage
-- ============================================
CREATE TABLE IF NOT EXISTS agent_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    problem_id UUID REFERENCES problems(id) ON DELETE SET NULL,
    provider VARCHAR(100) NOT NULL,
    model VARCHAR(100) NOT NULL,
    task_type VARCHAR(100) NOT NULL,
    input_tokens INTEGER,
    output_tokens INTEGER,
    status VARCHAR(50) NOT NULL,
    execution_metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agent_runs_user_id ON agent_runs(user_id);
CREATE INDEX IF NOT EXISTS idx_agent_runs_problem_id ON agent_runs(problem_id);
CREATE INDEX IF NOT EXISTS idx_agent_runs_provider ON agent_runs(provider);
CREATE INDEX IF NOT EXISTS idx_agent_runs_created_at ON agent_runs(created_at);

-- ============================================
-- Updated_at triggers
-- ============================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ language 'plpgsql';

DROP TRIGGER IF EXISTS update_profiles_updated_at ON profiles;
CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_problems_updated_at ON problems;
CREATE TRIGGER update_problems_updated_at BEFORE UPDATE ON problems FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_problem_analyses_updated_at ON problem_analyses;
CREATE TRIGGER update_problem_analyses_updated_at BEFORE UPDATE ON problem_analyses FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_patterns_updated_at ON patterns;
CREATE TRIGGER update_patterns_updated_at BEFORE UPDATE ON patterns FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_solutions_updated_at ON solutions;
CREATE TRIGGER update_solutions_updated_at BEFORE UPDATE ON solutions FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_learning_records_updated_at ON learning_records;
CREATE TRIGGER update_learning_records_updated_at BEFORE UPDATE ON learning_records FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Seed common DSA patterns
INSERT INTO patterns (name, description, category, prerequisites) VALUES
    ('Sliding Window', 'Technique for efficiently processing subarrays/substrings of a fixed or variable size window.', 'Array/String', '[]'::jsonb),
    ('Two Pointers', 'Uses two pointers to traverse a data structure, often from opposite ends or at different speeds.', 'Array/String', '[]'::jsonb),
    ('Binary Search', 'Efficient search algorithm on sorted data with O(log n) time complexity.', 'Searching', '[]'::jsonb),
    ('Dynamic Programming', 'Breaks problems into overlapping subproblems and caches results.', 'DP', '["Recursion"]'::jsonb),
    ('Graph Traversal', 'BFS/DFS for exploring nodes and edges in a graph.', 'Graph', '[]'::jsonb),
    ('Greedy', 'Makes locally optimal choices at each step.', 'Greedy', '[]'::jsonb),
    ('Backtracking', 'Systematically explores all possible configurations with constraint pruning.', 'Backtracking', '[]'::jsonb),
    ('Union Find', 'Disjoint-set data structure for tracking connected components.', 'Graph', '[]'::jsonb),
    ('Topological Sort', 'Orders vertices in a directed acyclic graph respecting edge directions.', 'Graph', '["Graph Traversal"]'::jsonb),
    ('Heap / Priority Queue', 'Efficiently retrieves min or max element during processing.', 'Data Structure', '[]'::jsonb)
ON CONFLICT (name) DO NOTHING;

-- ============================================
-- Phase A (V3.0): Multi-Platform Connections & External AC Verification
-- ============================================
CREATE TABLE IF NOT EXISTS platform_connections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    platform VARCHAR(50) NOT NULL,
    handle VARCHAR(150) NOT NULL,
    is_verified BOOLEAN NOT NULL DEFAULT false,
    verification_token VARCHAR(64) NOT NULL,
    profile_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    verified_at TIMESTAMPTZ,
    last_synced_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_id, platform)
);

CREATE INDEX IF NOT EXISTS idx_platform_connections_user_id ON platform_connections(user_id);
CREATE INDEX IF NOT EXISTS idx_platform_connections_platform ON platform_connections(platform);

DROP TRIGGER IF EXISTS update_platform_connections_updated_at ON platform_connections;
CREATE TRIGGER update_platform_connections_updated_at BEFORE UPDATE ON platform_connections FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE learning_records ADD COLUMN IF NOT EXISTS external_verified BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE learning_records ADD COLUMN IF NOT EXISTS external_submission_id TEXT;
ALTER TABLE learning_records ADD COLUMN IF NOT EXISTS external_verified_at TIMESTAMPTZ;
ALTER TABLE learning_records ADD COLUMN IF NOT EXISTS external_metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

-- ============================================
-- Privacy, Onboarding, Demo, Feedback & JWT Revocation Extensions
-- ============================================
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS portfolio_public BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS allow_cloud_compiler BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS onboarding_completed_at TIMESTAMPTZ NULL;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS bug_reports (
    id TEXT PRIMARY KEY,
    reporter_email TEXT,
    reporter_name TEXT,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    severity TEXT NOT NULL,
    page_url TEXT,
    steps_to_reproduce TEXT NOT NULL,
    expected_behavior TEXT,
    actual_behavior TEXT,
    diagnostics_json TEXT,
    attachments_meta_json TEXT,
    email_delivered BOOLEAN NOT NULL DEFAULT FALSE,
    delivery_channel TEXT NOT NULL DEFAULT 'stored_in_db',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS revoked_tokens (
    jti VARCHAR(64) PRIMARY KEY,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_revoked_tokens_expires_at ON revoked_tokens(expires_at);

CREATE TABLE IF NOT EXISTS canonical_analyses (
    canonical_key VARCHAR(160) PRIMARY KEY,
    platform VARCHAR(64),
    problem_identifier VARCHAR(160),
    prompt_version VARCHAR(32) NOT NULL DEFAULT 'v2',
    analysis_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    provider VARCHAR(100),
    model VARCHAR(150),
    hit_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_canonical_analyses_platform ON canonical_analyses(platform);
