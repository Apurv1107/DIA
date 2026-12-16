-- DIA Migration 003: Strict auth.uid() RLS Ownership & password_hash Column Lockdown
-- Supersedes permissive development policies in 001_initial_schema.sql and extends
-- 002_lockdown_rls.sql to newer tables (platform_connections, bug_reports) as well as
-- enforcing column-level privileges on sensitive fields.
--
-- Note: FastAPI connects via DATABASE_URL / SUPABASE_DB_URL (owner / service_role)
-- and validates JWTs + user_id ownership at the API layer. Browser clients using
-- PostgREST anon/authenticated keys have auth.uid() = NULL and are denied access
-- to all user-owned rows and password_hash.

-- 1. Drop any remaining permissive development policies idempotently
DROP POLICY IF EXISTS profiles_all ON profiles;
DROP POLICY IF EXISTS profiles_all_insert ON profiles;
DROP POLICY IF EXISTS problems_all ON problems;
DROP POLICY IF EXISTS problem_analyses_all ON problem_analyses;
DROP POLICY IF EXISTS patterns_read_all ON patterns;
DROP POLICY IF EXISTS problem_patterns_all ON problem_patterns;
DROP POLICY IF EXISTS solutions_all ON solutions;
DROP POLICY IF EXISTS test_cases_all ON test_cases;
DROP POLICY IF EXISTS execution_results_all ON execution_results;
DROP POLICY IF EXISTS learning_records_all ON learning_records;
DROP POLICY IF EXISTS agent_runs_all ON agent_runs;

-- 2. Enable and FORCE Row Level Security across all core tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles FORCE ROW LEVEL SECURITY;

ALTER TABLE problems ENABLE ROW LEVEL SECURITY;
ALTER TABLE problems FORCE ROW LEVEL SECURITY;

ALTER TABLE problem_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE problem_analyses FORCE ROW LEVEL SECURITY;

ALTER TABLE patterns ENABLE ROW LEVEL SECURITY;
ALTER TABLE patterns FORCE ROW LEVEL SECURITY;

ALTER TABLE problem_patterns ENABLE ROW LEVEL SECURITY;
ALTER TABLE problem_patterns FORCE ROW LEVEL SECURITY;

ALTER TABLE solutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE solutions FORCE ROW LEVEL SECURITY;

ALTER TABLE test_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE test_cases FORCE ROW LEVEL SECURITY;

ALTER TABLE execution_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE execution_results FORCE ROW LEVEL SECURITY;

ALTER TABLE learning_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_records FORCE ROW LEVEL SECURITY;

ALTER TABLE agent_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_runs FORCE ROW LEVEL SECURITY;

-- 3. Column-level protection: never expose or allow updating password_hash via PostgREST
REVOKE SELECT (password_hash), UPDATE (password_hash) ON public.profiles FROM anon, authenticated;

-- 4. Strict auth.uid() ownership policies on core tables
DROP POLICY IF EXISTS profiles_owner_only ON profiles;
CREATE POLICY profiles_owner_only ON profiles
    FOR ALL
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS problems_owner_only ON problems;
CREATE POLICY problems_owner_only ON problems
    FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS problem_analyses_owner_only ON problem_analyses;
CREATE POLICY problem_analyses_owner_only ON problem_analyses
    FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS solutions_owner_only ON solutions;
CREATE POLICY solutions_owner_only ON solutions
    FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS learning_records_owner_only ON learning_records;
CREATE POLICY learning_records_owner_only ON learning_records
    FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS agent_runs_owner_only ON agent_runs;
CREATE POLICY agent_runs_owner_only ON agent_runs
    FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS test_cases_owner_only ON test_cases;
CREATE POLICY test_cases_owner_only ON test_cases
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM public.problems p
            WHERE p.id = test_cases.problem_id AND p.user_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.problems p
            WHERE p.id = test_cases.problem_id AND p.user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS problem_patterns_owner_only ON problem_patterns;
CREATE POLICY problem_patterns_owner_only ON problem_patterns
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM public.problems p
            WHERE p.id = problem_patterns.problem_id AND p.user_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.problems p
            WHERE p.id = problem_patterns.problem_id AND p.user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS execution_results_owner_only ON execution_results;
CREATE POLICY execution_results_owner_only ON execution_results
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM public.solutions s
            WHERE s.id = execution_results.solution_id AND s.user_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.solutions s
            WHERE s.id = execution_results.solution_id AND s.user_id = auth.uid()
        )
    );

-- Read-only public pattern catalogue
DROP POLICY IF EXISTS patterns_public_read ON patterns;
CREATE POLICY patterns_public_read ON patterns FOR SELECT USING (true);

-- 5. Idempotently lock down newer runtime tables if present
DO $$
BEGIN
    IF to_regclass('public.platform_connections') IS NOT NULL THEN
        EXECUTE 'ALTER TABLE public.platform_connections ENABLE ROW LEVEL SECURITY';
        EXECUTE 'ALTER TABLE public.platform_connections FORCE ROW LEVEL SECURITY';
        EXECUTE 'DROP POLICY IF EXISTS platform_connections_owner_only ON public.platform_connections';
        EXECUTE 'CREATE POLICY platform_connections_owner_only ON public.platform_connections FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id)';
    END IF;

    IF to_regclass('public.bug_reports') IS NOT NULL THEN
        -- Service-role / backend DB connection only; deny all PostgREST anon/authenticated access
        EXECUTE 'ALTER TABLE public.bug_reports ENABLE ROW LEVEL SECURITY';
        EXECUTE 'ALTER TABLE public.bug_reports FORCE ROW LEVEL SECURITY';
        EXECUTE 'DROP POLICY IF EXISTS bug_reports_all ON public.bug_reports';
    END IF;
END $$;
