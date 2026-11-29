-- DIA Migration 002: Lock down permissive RLS policies
-- Because DIA uses custom JWT authentication in FastAPI (not Supabase Auth),
-- auth.uid() is always NULL for PostgREST clients. Leaving USING (true) policies
-- active exposes profiles.password_hash and all user data to the public anon key.
-- FastAPI connects via SUPABASE_DB_URL / service_role (bypassing RLS) and
-- enforces user_id ownership at the API layer.

-- Drop all permissive development policies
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

-- Ensure RLS remains enabled on all tables (with no permissive policies,
-- PostgREST anon/authenticated roles are denied by default).
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE problems ENABLE ROW LEVEL SECURITY;
ALTER TABLE problem_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE patterns ENABLE ROW LEVEL SECURITY;
ALTER TABLE problem_patterns ENABLE ROW LEVEL SECURITY;
ALTER TABLE solutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE test_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE execution_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_runs ENABLE ROW LEVEL SECURITY;

-- Allow read-only access to the public DSA patterns catalogue if needed
CREATE POLICY patterns_public_read ON patterns FOR SELECT USING (true);
