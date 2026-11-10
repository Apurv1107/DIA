import { createClient } from '@supabase/supabase-js'

let _supabase: ReturnType<typeof createClient> | null = null

export function getSupabase() {
  if (!_supabase) {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    if (supabaseUrl && supabaseAnonKey) {
      _supabase = createClient(supabaseUrl, supabaseAnonKey)
    }
  }
  return _supabase
}

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: { id: string; full_name: string | null; avatar_url: string | null; created_at: string; updated_at: string }
        Insert: { id?: string; full_name?: string | null; avatar_url?: string | null; created_at?: string; updated_at?: string }
        Update: { id?: string; full_name?: string | null; avatar_url?: string | null; created_at?: string; updated_at?: string }
      }
      problems: {
        Row: { id: string; user_id: string; title: string; platform: string | null; problem_url: string | null; description: string; difficulty: string | null; constraints: Json; examples: Json; tags: string[]; created_at: string; updated_at: string }
        Insert: { id?: string; user_id: string; title: string; platform?: string | null; problem_url?: string | null; description: string; difficulty?: string | null; constraints?: Json; examples?: Json; tags?: string[]; created_at?: string; updated_at?: string }
        Update: { id?: string; user_id?: string; title?: string; platform?: string | null; problem_url?: string | null; description?: string; difficulty?: string | null; constraints?: Json; examples?: Json; tags?: string[]; created_at?: string; updated_at?: string }
      }
      problem_analyses: {
        Row: { id: string; problem_id: string; user_id: string; analysis: Json; model: string | null; provider: string | null; prompt_version: string; created_at: string; updated_at: string }
        Insert: { id?: string; problem_id: string; user_id: string; analysis: Json; model?: string | null; provider?: string | null; prompt_version?: string; created_at?: string; updated_at?: string }
        Update: { id?: string; problem_id?: string; user_id?: string; analysis?: Json; model?: string | null; provider?: string | null; prompt_version?: string; created_at?: string; updated_at?: string }
      }
      patterns: {
        Row: { id: string; name: string; description: string | null; category: string | null; prerequisites: Json; created_at: string; updated_at: string }
        Insert: { id?: string; name: string; description?: string | null; category?: string | null; prerequisites?: Json; created_at?: string; updated_at?: string }
        Update: { id?: string; name?: string; description?: string | null; category?: string | null; prerequisites?: Json; created_at?: string; updated_at?: string }
      }
      problem_patterns: {
        Row: { id: string; problem_id: string; pattern_id: string; confidence_score: number; reasoning: string | null; created_at: string }
        Insert: { id?: string; problem_id: string; pattern_id: string; confidence_score?: number; reasoning?: string | null; created_at?: string }
        Update: { id?: string; problem_id?: string; pattern_id?: string; confidence_score?: number; reasoning?: string | null; created_at?: string }
      }
      solutions: {
        Row: { id: string; problem_id: string; user_id: string; approach_type: string; language: string; source_code: string; explanation: string | null; time_complexity: string | null; space_complexity: string | null; correctness_notes: string | null; is_ai_generated: boolean; created_at: string; updated_at: string }
        Insert: { id?: string; problem_id: string; user_id: string; approach_type: string; language: string; source_code: string; explanation?: string | null; time_complexity?: string | null; space_complexity?: string | null; correctness_notes?: string | null; is_ai_generated?: boolean; created_at?: string; updated_at?: string }
        Update: { id?: string; problem_id?: string; user_id?: string; approach_type?: string; language?: string; source_code?: string; explanation?: string | null; time_complexity?: string | null; space_complexity?: string | null; correctness_notes?: string | null; is_ai_generated?: boolean; created_at?: string; updated_at?: string }
      }
      test_cases: {
        Row: { id: string; problem_id: string; input_data: string; expected_output: string; test_type: string; is_public_example: boolean; created_at: string }
        Insert: { id?: string; problem_id: string; input_data: string; expected_output: string; test_type?: string; is_public_example?: boolean; created_at?: string }
        Update: { id?: string; problem_id?: string; input_data?: string; expected_output?: string; test_type?: string; is_public_example?: boolean; created_at?: string }
      }
      execution_results: {
        Row: { id: string; solution_id: string | null; test_case_id: string | null; status: string; execution_time: number | null; memory_usage: number | null; stdout: string | null; stderr: string | null; created_at: string }
        Insert: { id?: string; solution_id?: string | null; test_case_id?: string | null; status: string; execution_time?: number | null; memory_usage?: number | null; stdout?: string | null; stderr?: string | null; created_at?: string }
        Update: { id?: string; solution_id?: string | null; test_case_id?: string | null; status?: string; execution_time?: number | null; memory_usage?: number | null; stdout?: string | null; stderr?: string | null; created_at?: string }
      }
      learning_records: {
        Row: { id: string; user_id: string; problem_id: string; status: string; independent_attempt: boolean; hint_count: number; user_notes: string | null; confidence_rating: number | null; last_attempted_at: string | null; next_revision_at: string | null; created_at: string; updated_at: string }
        Insert: { id?: string; user_id: string; problem_id: string; status?: string; independent_attempt?: boolean; hint_count?: number; user_notes?: string | null; confidence_rating?: number | null; last_attempted_at?: string | null; next_revision_at?: string | null; created_at?: string; updated_at?: string }
        Update: { id?: string; user_id?: string; problem_id?: string; status?: string; independent_attempt?: boolean; hint_count?: number; user_notes?: string | null; confidence_rating?: number | null; last_attempted_at?: string | null; next_revision_at?: string | null; created_at?: string; updated_at?: string }
      }
      agent_runs: {
        Row: { id: string; user_id: string; problem_id: string | null; provider: string; model: string; task_type: string; input_tokens: number | null; output_tokens: number | null; status: string; execution_metadata: Json; created_at: string }
        Insert: { id?: string; user_id: string; problem_id?: string | null; provider: string; model: string; task_type: string; input_tokens?: number | null; output_tokens?: number | null; status: string; execution_metadata?: Json; created_at?: string }
        Update: { id?: string; user_id?: string; problem_id?: string | null; provider?: string; model?: string; task_type?: string; input_tokens?: number | null; output_tokens?: number | null; status?: string; execution_metadata?: Json; created_at?: string }
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]
