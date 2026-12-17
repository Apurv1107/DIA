'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useRef, useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { AuthGate } from '@/components/AuthGate'
import { Button } from '@/components/Button'
import { MotionCard } from '@/components/MotionCard'
import { BlurredSolutionExplorer } from '@/components/BlurredSolutionExplorer'
import { get, post } from '@/lib/api'
import { getAiEngineConfig, runLocalProblemAnalysis } from '@/lib/aiEngine'
import { Solution } from '@/types'
import { useParams, useRouter } from 'next/navigation'
import { ArrowRight, RefreshCw, Sparkles } from 'lucide-react'

export default function AnalyzePage() {
  return (
    <AuthGate
      title="Sign in to Run AI Analysis"
      description="Launch DIA's 6-agent Brute Force → Better → Optimal reasoning pipeline for your problems."
    >
      <AnalyzeContent />
    </AuthGate>
  )
}

function AnalyzeContent() {
  const params = useParams()
  const router = useRouter()
  const problemId = params.id as string

  const [result, setResult] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const initialStartedForId = useRef<string | null>(null)

  async function runAnalysis(forceRefresh = false) {
    setLoading(true)
    setError('')
    try {
      const aiConfig = getAiEngineConfig()
      if (aiConfig.mode === 'local_ollama') {
        const problemData = await get<any>(`/api/v1/problems/${problemId}`)
        const data = await runLocalProblemAnalysis(problemId, problemData, aiConfig)
        setResult(data)
        return
      }
      const query = forceRefresh ? '?force=true' : ''
      const data = await post(`/api/v1/problems/${problemId}/analyze-full${query}`, {})
      setResult(data)
    } catch (err: any) {
      setError(err.message || 'Analysis failed')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (initialStartedForId.current === problemId) return
    initialStartedForId.current = problemId
    const isForce =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('force') === 'true'
    runAnalysis(isForce)
  }, [problemId])

  if (loading) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <div className="flex items-center justify-center py-28 px-4">
          <MotionCard className="p-8 text-center max-w-md rounded-2xl">
            <div className="animate-spin rounded-full h-14 w-14 border-b-4 border-[var(--dia-accent)] mx-auto mb-4" />
            <h2 className="text-lg font-bold text-[var(--dia-fg)]">
              Running 6-Agent DIA Intelligence Pipeline...
            </h2>
            <p className="text-sm text-[var(--dia-muted)] mt-2 leading-relaxed">
              Analyzing problem statement, detecting DSA patterns, synthesizing all 3 Brute-Force &rarr; Better &rarr; Optimal solutions (Python, C++, Rust), and preparing your blurred study reveal.
            </p>
          </MotionCard>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <div className="flex items-center justify-center py-24 px-4">
          <MotionCard className="text-center p-8 border-rose-500/40 rounded-2xl max-w-lg">
            <h2 className="text-rose-400 font-bold text-lg mb-2">Analysis Failed</h2>
            <p className="text-rose-300 text-sm mb-6">{error}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button variant="outline" href={`/problems/${problemId}`}>
                Back to Problem
              </Button>
              <Button
                variant="outline"
                data-testid="switch-ai-engine-error-btn"
                onClick={() => window.dispatchEvent(new CustomEvent('dia:open-ai-engine'))}
              >
                Switch to Local AI / BYOK
              </Button>
              <Button variant="primary" onClick={() => runAnalysis(true)}>
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Analysis</span>
              </Button>
            </div>
          </MotionCard>
        </div>
      </div>
    )
  }

  if (!result) return null

  const {
    cached,
    analysis = {},
    pattern_detection = {},
    solutions = [],
    approaches = [],
    complexity = {},
    explanation = {},
    recommendations = {},
    provider,
    model,
  } = result

  // Normalize all 3 stages into Solution[] across python, cpp, and rust if persisted rows aren't populated
  const normalizedSolutions: Solution[] =
    Array.isArray(solutions) && solutions.length > 0
      ? (solutions as Solution[])
      : (approaches as any[]).flatMap((a: any, idx: number) => {
          const entries: Solution[] = []
          for (const [lang, field] of [
            ['python', 'python_code'],
            ['cpp', 'cpp_code'],
            ['rust', 'rust_code'],
          ] as const) {
            if (a[field]) {
              entries.push({
                id: `${a.approach_type}-${lang}-${idx}`,
                problem_id: problemId,
                user_id: '',
                approach_type: a.approach_type,
                language: lang,
                source_code: a[field],
                explanation: a.description,
                time_complexity: a.time_complexity,
                space_complexity: a.space_complexity,
                correctness_notes: a.mental_leap || a.correctness_notes,
                is_ai_generated: true,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              })
            }
          }
          return entries
        })

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase text-[var(--dia-accent)] mb-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Multi-Agent Analysis</span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-[var(--dia-fg)]">
              DIA Analysis Results
            </h1>
            <div className="flex items-center gap-2 text-xs font-mono text-[var(--dia-muted)] mt-1">
              <span>
                Powered by <strong className="text-[var(--dia-fg)]">{provider}</strong> ({model})
              </span>
              {cached && (
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-[var(--dia-secondary)] border border-emerald-500/30 font-semibold">
                  Cached (Instant)
                </span>
              )}
            </div>
          </div>

          <div className="flex gap-2">
            <Button variant="outline" onClick={() => runAnalysis(true)}>
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Regenerate</span>
            </Button>
            <Button variant="primary" onClick={() => router.push(`/problems/${problemId}`)}>
              <span>Open Practice Workspace</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        {/* Problem Analysis */}
        <MotionCard className="p-6 rounded-2xl space-y-4">
          <h2 className="text-base font-bold text-[var(--dia-fg)]">Problem Analysis</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 bg-[var(--dia-sub)] rounded-xl border border-[var(--dia-border-subtle)]">
              <h3 className="text-[11px] font-mono font-semibold text-[var(--dia-muted)] uppercase mb-1.5">
                Objective
              </h3>
              <p className="text-[var(--dia-fg)] text-sm leading-relaxed">{analysis.objective}</p>
            </div>
            <div className="p-4 bg-[var(--dia-sub)] rounded-xl border border-[var(--dia-border-subtle)]">
              <h3 className="text-[11px] font-mono font-semibold text-[var(--dia-muted)] uppercase mb-1.5">
                Assessed Difficulty
              </h3>
              <p className="text-[var(--dia-fg)] text-sm font-semibold capitalize">
                {analysis.difficulty_assessment}
              </p>
            </div>
            <div className="p-4 bg-[var(--dia-sub)] rounded-xl border border-[var(--dia-border-subtle)] md:col-span-2">
              <h3 className="text-[11px] font-mono font-semibold text-[var(--dia-muted)] uppercase mb-1.5">
                Critical Edge Cases
              </h3>
              <ul className="list-disc list-inside text-[var(--dia-fg)]/90 text-sm space-y-1">
                {((analysis.edge_cases as string[]) || []).map((ec: string, i: number) => (
                  <li key={i}>{ec}</li>
                ))}
              </ul>
            </div>
          </div>
        </MotionCard>

        {/* Pattern Detection */}
        <MotionCard className="p-6 rounded-2xl space-y-4">
          <h2 className="text-base font-bold text-[var(--dia-fg)]">Pattern Detection</h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 rounded-lg bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)] font-mono font-semibold text-xs">
              Primary: {pattern_detection.primary_pattern}
            </span>
            {((pattern_detection.secondary_patterns as string[]) || []).map(
              (p: string, i: number) => (
                <span
                  key={i}
                  className="px-3 py-1 rounded-lg bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] text-[var(--dia-fg)] font-mono text-xs"
                >
                  {p}
                </span>
              )
            )}
          </div>
          <p className="text-[var(--dia-fg)]/90 text-sm leading-relaxed">
            {pattern_detection.reasoning}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono font-semibold text-[var(--dia-muted)]">
              Algorithms:
            </span>
            {((pattern_detection.candidate_algorithms as string[]) || []).map(
              (alg: string, i: number) => (
                <span
                  key={i}
                  className="px-2 py-0.5 rounded bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] text-[var(--dia-muted)] font-mono text-xs"
                >
                  {alg}
                </span>
              )
            )}
          </div>
        </MotionCard>

        {/* All-3-Stage Blurred Solution Explorer */}
        <BlurredSolutionExplorer
          solutions={normalizedSolutions}
          approachesMeta={approaches || []}
        />

        {/* Complexity & Explanation */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <MotionCard className="p-6 rounded-2xl space-y-4">
            <h2 className="text-base font-bold text-[var(--dia-fg)]">Complexity Proof</h2>
            <div className="p-4 bg-[var(--dia-sub)] rounded-xl border border-[var(--dia-border-subtle)]">
              <h3 className="text-[11px] font-mono font-semibold text-[var(--dia-secondary)] uppercase mb-1">
                Time Complexity
              </h3>
              <p className="text-[var(--dia-fg)] text-sm leading-relaxed">
                {complexity.time_complexity}
              </p>
            </div>
            <div className="p-4 bg-[var(--dia-sub)] rounded-xl border border-[var(--dia-border-subtle)]">
              <h3 className="text-[11px] font-mono font-semibold text-[var(--dia-accent)] uppercase mb-1">
                Space Complexity
              </h3>
              <p className="text-[var(--dia-fg)] text-sm leading-relaxed">
                {complexity.space_complexity}
              </p>
            </div>
          </MotionCard>

          <MotionCard className="p-6 rounded-2xl space-y-4">
            <h2 className="text-base font-bold text-[var(--dia-fg)]">
              Step-by-Step Explanation &amp; Dry Run
            </h2>
            <p className="text-[var(--dia-fg)]/90 text-sm leading-relaxed">
              {explanation.algorithm_explanation}
            </p>
            {explanation.dry_run && (
              <pre className="bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] p-4 rounded-xl text-xs text-[var(--dia-fg)] font-mono whitespace-pre-wrap leading-relaxed">
                {explanation.dry_run}
              </pre>
            )}
            {Array.isArray(recommendations.related_problems) &&
              recommendations.related_problems.length > 0 && (
                <div className="pt-2 border-t border-[var(--dia-border-subtle)]">
                  <h3 className="text-xs font-mono font-semibold uppercase text-[var(--dia-muted)] mb-2">
                    Related Practice Problems
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {recommendations.related_problems.map((rp: string, i: number) => (
                      <span
                        key={i}
                        className="px-2.5 py-1 bg-[var(--dia-sub)] border border-[var(--dia-border)] text-[var(--dia-accent)] rounded-md text-xs font-mono"
                      >
                        {rp}
                      </span>
                    ))}
                  </div>
                </div>
              )}
          </MotionCard>
        </div>
      </div>
    </div>
  )
}
