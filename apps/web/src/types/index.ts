export interface Problem {
  id: string
  user_id: string
  title: string
  platform: string | null
  problem_url: string | null
  description: string
  difficulty: string | null
  constraints: unknown[]
  examples: unknown[]
  tags: string[]
  created_at: string
  updated_at: string
}

export interface ProblemAnalysis {
  id: string
  problem_id: string
  user_id: string
  analysis: Record<string, unknown>
  model: string | null
  provider: string | null
  prompt_version: string
  created_at: string
  updated_at: string
}

export interface Solution {
  id: string
  problem_id: string
  user_id: string
  approach_type: string
  language: string
  source_code: string
  explanation: string | null
  time_complexity: string | null
  space_complexity: string | null
  correctness_notes: string | null
  is_ai_generated: boolean
  created_at: string
  updated_at: string
}

export interface LearningRecord {
  id: string
  user_id: string
  problem_id: string
  status: string
  independent_attempt: boolean
  hint_count: number
  user_notes: string | null
  confidence_rating: number | null
  last_attempted_at: string | null
  next_revision_at: string | null
  external_verified?: boolean
  external_submission_id?: string | null
  external_verified_at?: string | null
  external_metadata?: Record<string, unknown>
  created_at: string
  updated_at: string
}

export interface PlatformConnection {
  id: string
  platform: 'leetcode' | 'codeforces' | 'codechef' | 'gfg' | string
  handle: string
  is_verified: boolean
  verification_token: string
  instructions: string
  profile_metadata: Record<string, any>
  verified_at: string | null
  last_synced_at: string | null
}

export interface CatalogProblem {
  platform: string
  problem_identifier: string
  title: string
  difficulty: string
  rating: number | null
  tags: string[]
  company_tags: string[]
  problem_url: string
}

export interface User {
  id: string
  email: string | null
  full_name: string | null
  portfolio_public?: boolean
  allow_cloud_compiler?: boolean
  onboarding_completed_at?: string | null
  is_demo?: boolean
}

export interface AnalysisResult {
  problem_id: string
  analysis: Record<string, unknown>
  pattern_detection: Record<string, unknown>
  solutions: Array<{
    approach_type: string
    description: string
    algorithm_steps: string[]
    python_code: string
    cpp_code: string
    time_complexity: string
    space_complexity: string
    correctness_notes: string
    trade_offs: string
  }>
  complexity: Record<string, unknown>
  explanation: Record<string, unknown>
  recommendations: Record<string, unknown>
  provider: string
  model: string
  analyzed_at: string
}
