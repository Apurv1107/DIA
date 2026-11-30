'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useRef, useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { Button } from '@/components/Button'
import { MotionCard } from '@/components/MotionCard'
import {
  AlgorithmVisualizer,
  VisualTrace,
  AudioExplainer,
} from '@/components/AlgorithmVisualizer'
import { AudioCoachPanel } from '@/components/AudioCoachPanel'
import { get, post } from '@/lib/api'
import { Problem, ProblemAnalysis, Solution, LearningRecord } from '@/types'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'

function getDifficultyBadgeClass(difficulty?: string | null) {
  switch ((difficulty || 'medium').toLowerCase()) {
    case 'easy':
      return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35'
    case 'hard':
      return 'bg-rose-500/15 text-rose-400 border-rose-500/35'
    default:
      return 'bg-amber-500/15 text-amber-400 border-amber-500/35'
  }
}

export default function ProblemDetailPage() {
  const params = useParams()
  const router = useRouter()
  const problemId = params.id as string

  const [problem, setProblem] = useState<Problem | null>(null)
  const [analyses, setAnalyses] = useState<ProblemAnalysis[]>([])
  const [solutions, setSolutions] = useState<Solution[]>([])
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')

  // Lifted Simulator + Voice Coach synchronized state (decoupled panels, synced steps!)
  const [visualTrace, setVisualTrace] = useState<VisualTrace | null>(null)
  const [audioExplainer, setAudioExplainer] = useState<AudioExplainer | null>(null)
  const [simStepIdx, setSimStepIdx] = useState<number>(0)
  const [pauseSimSignal, setPauseSimSignal] = useState<number>(0)

  // Resizable Split-Pane Workspace state (percentage width of left main pane on lg+ screens)
  const splitContainerRef = useRef<HTMLDivElement | null>(null)
  const [leftPanePct, setLeftPanePct] = useState<number>(62)
  const [isDraggingSplit, setIsDraggingSplit] = useState<boolean>(false)

  // Progressive Hint Ladder & Solution Comparator state
  const [unlockedHints, setUnlockedHints] = useState<number>(0)
  const [showSolutions, setShowSolutions] = useState<boolean>(false)
  const [selectedApproach, setSelectedApproach] = useState<string>('brute_force')
  const [selectedLang, setSelectedLang] = useState<'python' | 'cpp' | 'rust'>('python')
  const [copied, setCopied] = useState(false)

  // Learning Progress & Spaced-Repetition state
  const [recordStatus, setRecordStatus] = useState<string>('not_attempted')
  const [confidence, setConfidence] = useState<number>(3)
  const [hintCount, setHintCount] = useState<number>(0)
  const [userNotes, setUserNotes] = useState<string>('')
  const [nextRevisionAt, setNextRevisionAt] = useState<string | null>(null)
  const [externalVerified, setExternalVerified] = useState<boolean>(false)
  const [externalMeta, setExternalMeta] = useState<Record<string, any>>({})
  const [verifyingAc, setVerifyingAc] = useState<boolean>(false)
  const [verifyMessage, setVerifyMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [savingRecord, setSavingRecord] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState('')

  useEffect(() => {
    async function loadWorkspace() {
      setLoading(true)
      setPageError('')
      try {
        const [pRes, aRes, sRes, lrRes] = await Promise.all([
          get<Problem>(`/api/v1/problems/${problemId}`),
          get<ProblemAnalysis[]>(`/api/v1/problems/${problemId}/analysis`),
          get<Solution[]>(`/api/v1/problems/${problemId}/solutions`),
          get<LearningRecord | null>(`/api/v1/problems/${problemId}/learning-record`),
        ])
        setProblem(pRes)
        const loadedAnalyses = aRes || []
        setAnalyses(loadedAnalyses)

        const rawTop = (loadedAnalyses[0]?.analysis || {}) as Record<string, any>
        if (rawTop.visual_trace) {
          setVisualTrace(rawTop.visual_trace as VisualTrace)
          setSimStepIdx(0)
        }
        if (rawTop.audio_explainer) {
          setAudioExplainer(rawTop.audio_explainer as AudioExplainer)
        }

        const loadedSolutions = sRes || []
        setSolutions(loadedSolutions)

        // Start learners at Brute Force when available so they walk Brute -> Optimized -> Optimal!
        const types = Array.from(new Set(loadedSolutions.map((s) => s.approach_type)))
        if (types.includes('brute_force')) setSelectedApproach('brute_force')
        else if (types.includes('optimized')) setSelectedApproach('optimized')
        else if (types.includes('optimal')) setSelectedApproach('optimal')
        else if (types.length > 0) setSelectedApproach(types[0])

        if (lrRes) {
          setRecordStatus(lrRes.status || 'not_attempted')
          if (lrRes.confidence_rating) setConfidence(lrRes.confidence_rating)
          setHintCount(lrRes.hint_count || 0)
          setUserNotes(lrRes.user_notes || '')
          setNextRevisionAt(lrRes.next_revision_at || null)
          setExternalVerified(Boolean(lrRes.external_verified))
          setExternalMeta((lrRes.external_metadata as Record<string, any>) || {})
        }
      } catch (err: any) {
        setPageError(err.message || 'Failed to load problem workspace')
        setProblem(null)
      } finally {
        setLoading(false)
      }
    }

    loadWorkspace()
  }, [problemId])

  function handleSplitMouseDown(e: React.MouseEvent) {
    e.preventDefault()
    setIsDraggingSplit(true)

    const onMove = (ev: MouseEvent) => {
      const container = splitContainerRef.current
      if (!container) return
      const rect = container.getBoundingClientRect()
      if (rect.width <= 0) return
      const pct = ((ev.clientX - rect.left) / rect.width) * 100
      setLeftPanePct(Math.min(76, Math.max(44, Number(pct.toFixed(1)))))
    }

    const onUp = () => {
      setIsDraggingSplit(false)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }

    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  function handleUnlockNextHint() {
    setUnlockedHints((prev) => {
      const next = Math.min(3, prev + 1)
      setHintCount((hc) => Math.max(hc, next))
      if (recordStatus === 'not_attempted') {
        setRecordStatus('solved_with_hints')
      }
      return next
    })
  }

  async function handleCopyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard blocked
    }
  }

  async function handleSubmitOnOriginPlatform() {
    if (activeSolution?.source_code) {
      try {
        await navigator.clipboard.writeText(activeSolution.source_code)
      } catch {
        // Ignore clipboard failure
      }
    }
    if (problem?.problem_url) {
      window.open(problem.problem_url, '_blank', 'noopener,noreferrer')
      setVerifyMessage({
        type: 'ok',
        text: activeSolution?.source_code
          ? 'Solution copied to clipboard & platform opened! Paste, submit, then click "Verify Official AC".'
          : 'Platform opened! Submit your solution there, then click "Verify Official AC".',
      })
    }
  }

  async function handleVerifyExternalAc() {
    setVerifyingAc(true)
    setVerifyMessage(null)
    try {
      const res = await post<{
        verified: boolean
        platform: string
        handle: string
        proof?: Record<string, any>
        message: string
      }>(`/api/v1/problems/${problemId}/verify-external`, {})

      if (res.verified) {
        setExternalVerified(true)
        setExternalMeta(res.proof || { handle: res.handle, platform: res.platform })
        if (recordStatus === 'not_attempted') {
          setRecordStatus('solved_independently')
        }
        setVerifyMessage({ type: 'ok', text: res.message })
      } else {
        setVerifyMessage({ type: 'err', text: res.message })
      }
    } catch (err: any) {
      setVerifyMessage({
        type: 'err',
        text: err.message || 'Could not verify submission on external platform',
      })
    } finally {
      setVerifyingAc(false)
    }
  }

  async function handleSaveProgress(e: React.FormEvent) {
    e.preventDefault()
    setSavingRecord(true)
    setSaveSuccess('')
    try {
      const saved = await post<LearningRecord>('/api/v1/learning-records', {
        problem_id: problemId,
        status: recordStatus,
        independent_attempt: recordStatus === 'solved_independently' && hintCount === 0,
        hint_count: hintCount,
        confidence_rating: confidence,
        user_notes: userNotes.trim() || null,
      })
      setNextRevisionAt(saved.next_revision_at)
      setSaveSuccess('Progress saved & spaced-repetition schedule updated!')
      setTimeout(() => setSaveSuccess(''), 3500)
    } catch (err: any) {
      setPageError(err.message || 'Failed to save learning progress')
    } finally {
      setSavingRecord(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <div className="flex justify-center py-24">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-500" />
        </div>
      </div>
    )
  }

  if (!problem) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <div className="max-w-xl mx-auto px-6 py-20 text-center">
          <MotionCard className="p-8 rounded-2xl">
            <h2 className="text-xl font-bold text-[var(--dia-fg)] mb-2">Problem not found</h2>
            {pageError && <p className="text-rose-400 text-sm mb-4">{pageError}</p>}
            <Button variant="primary" href="/problems">
              Back to Problems
            </Button>
          </MotionCard>
        </div>
      </div>
    )
  }

  const latestAnalysis = analyses[0]
  const rawPayload = (latestAnalysis?.analysis || {}) as Record<string, any>
  const probAnalysis = (rawPayload.problem_analysis || rawPayload) as Record<string, any>
  const patternInfo = (rawPayload.pattern_detection || {}) as Record<string, any>
  const approachesMeta = (rawPayload.approaches || []) as Array<Record<string, any>>
  const complexityInfo = (rawPayload.complexity || {}) as Record<string, any>
  const explanationInfo = (rawPayload.explanation || {}) as Record<string, any>
  const recInfo = (rawPayload.recommendations || {}) as Record<string, any>

  // Consider AI intelligence analysis present only when pattern/approaches/solutions exist (not just standalone visual_trace/audio_explainer)
  const hasFullAiAnalysis = Boolean(
    latestAnalysis &&
      (probAnalysis.objective ||
        patternInfo.primary_pattern ||
        rawPayload.primary_pattern ||
        approachesMeta.length > 0 ||
        solutions.length > 0)
  )

  const primaryPattern =
    patternInfo.primary_pattern || rawPayload.primary_pattern || null
  const observations: string[] = Array.isArray(probAnalysis.observations)
    ? probAnalysis.observations
    : []
  const edgeCases: string[] = Array.isArray(probAnalysis.edge_cases)
    ? probAnalysis.edge_cases
    : []

  const bestApproachMeta =
    approachesMeta.find((a) => a.approach_type === 'optimal') ||
    approachesMeta[approachesMeta.length - 1] ||
    null

  const approachOrder = ['brute_force', 'optimized', 'optimal']
  const availableApproaches = Array.from(
    new Set(solutions.map((s) => s.approach_type))
  ).sort((a, b) => {
    const ia = approachOrder.indexOf(a)
    const ib = approachOrder.indexOf(b)
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
  })

  const activeSolution =
    solutions.find(
      (s) => s.approach_type === selectedApproach && s.language === selectedLang
    ) ||
    solutions.find((s) => s.approach_type === selectedApproach) ||
    solutions[0]

  const activeApproachMeta = approachesMeta.find(
    (a) => a.approach_type === activeSolution?.approach_type
  )

  return (
    <div className={`min-h-screen ${isDraggingSplit ? 'select-none cursor-col-resize' : ''}`}>
      <Navbar />

      {/* Screen-Resolution Adaptive Workspace Container (scales smoothly up to 1800px!) */}
      <div className="w-full max-w-[1800px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-6">
        {/* Top Harmonized Problem Header */}
        <div className="flex flex-col xl:flex-row justify-between xl:items-start gap-4 mb-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--dia-fg)]">
                {problem.title}
              </h1>
              {problem.platform && (
                <span className="px-2.5 py-0.5 bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] text-[var(--dia-muted)] rounded-md text-xs font-mono uppercase">
                  {problem.platform}
                </span>
              )}
              {problem.difficulty && (
                <span
                  className={`px-2.5 py-0.5 rounded-md border text-xs font-mono font-semibold capitalize ${getDifficultyBadgeClass(
                    problem.difficulty
                  )}`}
                >
                  {problem.difficulty}
                </span>
              )}
              {externalVerified && (
                <span className="px-2.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/35 text-xs font-mono font-bold">
                  ✓ Verified AC{externalMeta?.handle ? ` (@${externalMeta.handle})` : ''}
                </span>
              )}
            </div>

            {Array.isArray(problem.tags) && problem.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2.5">
                {problem.tags.map((tag, i) => (
                  <span
                    key={i}
                    className="px-2.5 py-0.5 rounded-md bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] text-[var(--dia-muted)] text-xs font-mono"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Desktop Split Ratio Quick Presets */}
            <div className="hidden lg:inline-flex items-center rounded-lg border border-[var(--dia-border-subtle)] bg-[var(--dia-sub)] p-1 text-[11px] font-mono mr-1">
              {[
                { label: '50/50', pct: 50 },
                { label: '62/38', pct: 62 },
                { label: '72/28', pct: 72 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  title="Adjust workspace split ratio (or drag the center divider)"
                  onClick={() => setLeftPanePct(preset.pct)}
                  className={`px-2 py-0.5 rounded transition-colors ${
                    Math.abs(leftPanePct - preset.pct) < 5
                      ? 'bg-orange-600 text-white font-semibold'
                      : 'text-[var(--dia-muted)] hover:text-[var(--dia-fg)]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {problem.problem_url && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSubmitOnOriginPlatform}
              >
                Submit on {problem.platform || 'Platform'} &#8599;
              </Button>
            )}
            <Button variant="outline" size="sm" href="/problems">
              All Problems
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() =>
                router.push(
                  hasFullAiAnalysis
                    ? `/problems/${problemId}/analyze?force=true`
                    : `/problems/${problemId}/analyze`
                )
              }
            >
              {hasFullAiAnalysis ? 'Re-Analyze with AI' : 'Analyze with AI'}
            </Button>
          </div>
        </div>

        {pageError && (
          <div className="mb-6 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-sm">
            {pageError}
          </div>
        )}

        {/* Resizable Split-Pane Workspace: Stacks cleanly on mobile/tablet, draggable split on lg+ */}
        <div
          ref={splitContainerRef}
          style={{ '--left-pane': `${leftPanePct}%` } as React.CSSProperties}
          className="flex flex-col lg:flex-row lg:items-start gap-6 lg:gap-0"
        >
          {/* LEFT MAIN ARENA PANE */}
          <div className="w-full lg:w-[var(--left-pane)] min-w-0 space-y-6">
            {/* Problem Statement Node Card */}
            <MotionCard className="p-6 rounded-2xl">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-base font-bold text-[var(--dia-fg)]">
                  Problem Statement
                </h2>
                <span className="text-[11px] font-mono text-[var(--dia-muted)]">
                  SPECIFICATION
                </span>
              </div>
              <div className="text-sm text-[var(--dia-fg)]/90 whitespace-pre-wrap leading-relaxed font-sans">
                {problem.description}
              </div>
              {Array.isArray(problem.constraints) && problem.constraints.length > 0 && (
                <div className="mt-4 pt-4 border-t border-[var(--dia-border-subtle)]">
                  <h3 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--dia-muted)] mb-2">
                    Constraints
                  </h3>
                  <ul className="list-disc list-inside text-xs font-mono text-[var(--dia-fg)]/85 space-y-1">
                    {problem.constraints.map((c, idx) => (
                      <li key={idx}>{String(c)}</li>
                    ))}
                  </ul>
                </div>
              )}
            </MotionCard>

            {/* Standalone Interactive Algorithm Visual Simulator (Decoupled from Voice Coach!) */}
            <AlgorithmVisualizer
              problemId={problemId}
              trace={visualTrace}
              onTraceLoaded={(t) => {
                setVisualTrace(t)
                setSimStepIdx(0)
              }}
              stepIdx={simStepIdx}
              onStepIdxChange={setSimStepIdx}
              externalPauseSignal={pauseSimSignal}
            />

            {!hasFullAiAnalysis ? (
              <MotionCard className="p-8 text-center rounded-2xl">
                <span className="inline-block px-2.5 py-0.5 rounded-md bg-orange-500/15 border border-[var(--dia-border)] text-[var(--dia-accent)] font-mono text-[11px] font-semibold uppercase mb-2">
                  6-Agent Reasoning Pipeline
                </span>
                <h3 className="text-lg font-bold text-[var(--dia-fg)] mb-2">
                  Ready for AI Intelligence Analysis
                </h3>
                <p className="text-sm text-[var(--dia-muted)] mb-5 max-w-xl mx-auto leading-relaxed">
                  Run DIA&apos;s multi-agent pipeline to unlock progressive Socratic hints, pattern classification, Brute-Force &rarr; Better &rarr; Optimal code in Python, C++, &amp; Rust, Big-O proofs, and a step-by-step dry run.
                </p>
                <Button
                  variant="primary"
                  onClick={() => router.push(`/problems/${problemId}/analyze`)}
                >
                  Run Full AI Analysis
                </Button>
              </MotionCard>
            ) : (
              <>
                {/* Progressive Socratic Hint Ladder (Harmonized Dark/Vellum Surface) */}
                <MotionCard className="p-6 rounded-2xl">
                  <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 mb-4">
                    <div>
                      <div className="text-[11px] font-mono font-semibold uppercase text-amber-400 mb-0.5">
                        Active Recall Ladder
                      </div>
                      <h2 className="text-base font-bold text-[var(--dia-fg)]">
                        Progressive Socratic Hints
                      </h2>
                      <p className="text-xs text-[var(--dia-muted)] mt-0.5">
                        Try solving independently first — unlock hints one step at a time ({unlockedHints}/3 unlocked).
                      </p>
                    </div>
                    {unlockedHints < 3 && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleUnlockNextHint}
                        className="border-amber-500/40 text-amber-400 hover:border-amber-400"
                      >
                        Unlock Hint {unlockedHints + 1}
                      </Button>
                    )}
                  </div>

                  {unlockedHints > 0 && (
                    <div className="space-y-2.5 pt-2 border-t border-[var(--dia-border-subtle)]">
                      {unlockedHints >= 1 && (
                        <div className="p-3.5 bg-[var(--dia-sub)] rounded-xl border border-[var(--dia-border-subtle)] text-sm">
                          <span className="font-mono font-semibold text-xs text-amber-400 block mb-1">
                            HINT 1 · KEY OBSERVATION
                          </span>
                          <span className="text-[var(--dia-fg)]">
                            {observations[0] ||
                              probAnalysis.objective ||
                              'Examine how constraints limit nested loops.'}
                          </span>
                        </div>
                      )}
                      {unlockedHints >= 2 && (
                        <div className="p-3.5 bg-[var(--dia-sub)] rounded-xl border border-[var(--dia-border-subtle)] text-sm">
                          <span className="font-mono font-semibold text-xs text-amber-400 block mb-1">
                            HINT 2 · PATTERN &amp; DATA STRUCTURES
                          </span>
                          <span className="text-[var(--dia-fg)]">
                            Primary pattern is <strong>{primaryPattern || 'N/A'}</strong>
                            {Array.isArray(patternInfo.data_structures) &&
                            patternInfo.data_structures.length > 0
                              ? ` using ${patternInfo.data_structures.join(', ')}.`
                              : '.'}
                          </span>
                        </div>
                      )}
                      {unlockedHints >= 3 && (
                        <div className="p-3.5 bg-[var(--dia-sub)] rounded-xl border border-[var(--dia-border-subtle)] text-sm">
                          <span className="font-mono font-semibold text-xs text-amber-400 block mb-1.5">
                            HINT 3 · ALGORITHM BLUEPRINT
                          </span>
                          {Array.isArray(bestApproachMeta?.algorithm_steps) &&
                          bestApproachMeta.algorithm_steps.length > 0 ? (
                            <ol className="list-decimal list-inside text-[var(--dia-fg)] space-y-1 text-xs leading-relaxed">
                              {bestApproachMeta.algorithm_steps.map((st: string, i: number) => (
                                <li key={i}>{st}</li>
                              ))}
                            </ol>
                          ) : (
                            <p className="text-[var(--dia-fg)] text-xs leading-relaxed">
                              {explanationInfo.algorithm_explanation || bestApproachMeta?.description}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </MotionCard>

                {/* AI Analysis & Pattern Detection */}
                <MotionCard className="p-6 rounded-2xl space-y-5">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <h2 className="text-base font-bold text-[var(--dia-fg)]">
                      Problem Breakdown &amp; Pattern Classification
                    </h2>
                    {latestAnalysis && (
                      <span className="text-xs font-mono text-[var(--dia-muted)]">
                        {latestAnalysis.provider} · {latestAnalysis.model}
                      </span>
                    )}
                  </div>

                  {probAnalysis.objective && (
                    <div className="p-4 bg-[var(--dia-sub)] rounded-xl border border-[var(--dia-border-subtle)]">
                      <h3 className="text-[11px] font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1">
                        Objective
                      </h3>
                      <p className="text-sm text-[var(--dia-fg)] leading-relaxed">
                        {probAnalysis.objective}
                      </p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 bg-orange-500/10 rounded-xl border border-[var(--dia-border)]">
                      <div className="flex justify-between items-center mb-1">
                        <h3 className="text-[11px] font-mono font-semibold uppercase text-[var(--dia-accent)]">
                          Primary DSA Pattern
                        </h3>
                        {typeof patternInfo.confidence_score === 'number' && (
                          <span className="text-xs font-mono font-semibold text-emerald-400">
                            {Math.round(patternInfo.confidence_score * 100)}% match
                          </span>
                        )}
                      </div>
                      <p className="text-base font-bold text-[var(--dia-fg)]">
                        {primaryPattern || 'N/A'}
                      </p>
                      {Array.isArray(patternInfo.secondary_patterns) &&
                        patternInfo.secondary_patterns.length > 0 && (
                          <p className="text-xs text-[var(--dia-muted)] mt-1">
                            Secondary: {patternInfo.secondary_patterns.join(', ')}
                          </p>
                        )}
                    </div>

                    <div className="p-4 bg-[var(--dia-sub)] rounded-xl border border-[var(--dia-border-subtle)]">
                      <h3 className="text-[11px] font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1">
                        Candidate Data Structures
                      </h3>
                      <p className="text-sm font-medium text-[var(--dia-fg)]">
                        {Array.isArray(patternInfo.data_structures) &&
                        patternInfo.data_structures.length > 0
                          ? patternInfo.data_structures.join(', ')
                          : 'Standard primitives'}
                      </p>
                      {Array.isArray(patternInfo.candidate_algorithms) &&
                        patternInfo.candidate_algorithms.length > 0 && (
                          <p className="text-xs text-[var(--dia-muted)] mt-1">
                            Algorithms: {patternInfo.candidate_algorithms.join(', ')}
                          </p>
                        )}
                    </div>
                  </div>

                  {patternInfo.reasoning && (
                    <p className="text-sm text-[var(--dia-fg)]/90 leading-relaxed">
                      {patternInfo.reasoning}
                    </p>
                  )}

                  {edgeCases.length > 0 && (
                    <div>
                      <h3 className="text-[11px] font-mono font-semibold uppercase text-[var(--dia-muted)] mb-2">
                        Critical Edge Cases
                      </h3>
                      <ul className="list-disc list-inside text-sm text-[var(--dia-fg)]/90 space-y-1">
                        {edgeCases.map((ec, i) => (
                          <li key={i}>{ec}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </MotionCard>

                {/* 3-Stage Optimal Thinker Journey + Interactive Solution Comparator */}
                {solutions.length > 0 && (
                  <MotionCard className="rounded-2xl overflow-hidden">
                    <div className="p-5 border-b border-[var(--dia-border-subtle)] flex flex-wrap justify-between items-center gap-3">
                      <div>
                        <div className="text-[11px] font-mono font-bold uppercase text-[var(--dia-accent)]">
                          Optimal Thinker Progression
                        </div>
                        <h2 className="text-lg font-bold text-[var(--dia-fg)]">
                          Brute Force &rarr; Better &rarr; Optimal Journey
                        </h2>
                        <p className="text-xs text-[var(--dia-muted)]">
                          Click each stage to learn what bottleneck hurts, what mental clue unlocks the next level, and compare code.
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowSolutions((v) => !v)}
                      >
                        {showSolutions ? 'Hide Code' : 'Reveal Full Solutions'}
                      </Button>
                    </div>

                    <div className="p-5 space-y-5">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        {availableApproaches.map((appType, idx) => {
                          const meta =
                            approachesMeta.find((a) => a.approach_type === appType) || {}
                          const sampleSol = solutions.find((s) => s.approach_type === appType)
                          const isSelected = selectedApproach === appType
                          const stageTitle =
                            appType === 'brute_force'
                              ? `${idx + 1}. Brute Force`
                              : appType === 'optimized'
                                ? `${idx + 1}. Better / Optimized`
                                : `${idx + 1}. Optimal Thinker ★`
                          return (
                            <button
                              key={appType}
                              type="button"
                              onClick={() => setSelectedApproach(appType)}
                              className={`text-left p-3.5 rounded-xl border transition-all ${
                                isSelected
                                  ? 'border-[var(--dia-accent)] bg-orange-500/15 shadow-sm'
                                  : 'border-[var(--dia-border-subtle)] bg-[var(--dia-sub)] opacity-85 hover:opacity-100'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 mb-1">
                                <span className="text-xs font-bold text-[var(--dia-fg)]">
                                  {stageTitle}
                                </span>
                                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[var(--dia-surface-solid)] text-[var(--dia-accent)] font-bold">
                                  {sampleSol?.time_complexity || meta.time_complexity || 'O(?)'}
                                </span>
                              </div>
                              <p className="text-[11px] text-[var(--dia-muted)] line-clamp-2">
                                {meta.description || sampleSol?.explanation || 'Click to inspect approach'}
                              </p>
                            </button>
                          )
                        })}
                      </div>

                      {activeSolution && (
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap gap-2 text-xs font-mono">
                              <span className="px-2.5 py-1 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-semibold">
                                Time: {activeSolution.time_complexity || 'N/A'}
                              </span>
                              <span className="px-2.5 py-1 rounded-md bg-orange-500/15 text-[var(--dia-accent)] border border-orange-500/30 font-semibold">
                                Space: {activeSolution.space_complexity || 'N/A'}
                              </span>
                            </div>

                            {availableApproaches.indexOf(selectedApproach) <
                              availableApproaches.length - 1 && (
                              <Button
                                type="button"
                                size="sm"
                                variant="primary"
                                onClick={() => {
                                  const nextIdx =
                                    availableApproaches.indexOf(selectedApproach) + 1
                                  if (availableApproaches[nextIdx]) {
                                    setSelectedApproach(availableApproaches[nextIdx])
                                  }
                                }}
                              >
                                Level Up to Next Stage &rarr;
                              </Button>
                            )}
                          </div>

                          {activeSolution.explanation && (
                            <p className="text-sm text-[var(--dia-fg)] leading-relaxed">
                              {activeSolution.explanation}
                            </p>
                          )}

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                            <div className="p-3.5 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] leading-relaxed">
                              <div className="font-mono font-bold text-rose-400 mb-1">
                                {selectedApproach === 'optimal'
                                  ? '✓ WHY THIS HITS OPTIMAL BOUND'
                                  : '🔍 BOTTLENECK AT THIS STAGE'}
                              </div>
                              <p className="text-[var(--dia-muted)]">
                                {activeApproachMeta?.bottleneck ||
                                  activeApproachMeta?.trade_offs ||
                                  'Inspect time/space growth against input constraints to spot repeated work.'}
                              </p>
                            </div>

                            <div className="p-3.5 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] leading-relaxed">
                              <div className="font-mono font-bold text-emerald-400 mb-1">
                                💡 HOW AN OPTIMAL THINKER LEVELS UP
                              </div>
                              <p className="text-[var(--dia-muted)]">
                                {activeApproachMeta?.mental_leap ||
                                  activeSolution.correctness_notes ||
                                  'Identify the core problem invariant that eliminates redundant state checks.'}
                              </p>
                            </div>
                          </div>
                        </div>
                      )}

                      {showSolutions && activeSolution && (
                        <div className="pt-3 border-t border-[var(--dia-border-subtle)] space-y-3">
                          <div className="flex flex-wrap justify-between items-center gap-3">
                            <div className="flex gap-1.5 bg-[var(--dia-sub)] p-1 rounded-lg border border-[var(--dia-border-subtle)]">
                              {(
                                ['python', 'cpp', 'rust'].filter(
                                  (lang) =>
                                    lang !== 'rust' ||
                                    solutions.some((s) => s.language === 'rust')
                                ) as Array<'python' | 'cpp' | 'rust'>
                              ).map((lang) => (
                                <button
                                  key={lang}
                                  type="button"
                                  onClick={() => setSelectedLang(lang)}
                                  className={`px-3 py-1 rounded text-xs font-mono font-semibold transition-colors ${
                                    selectedLang === lang
                                      ? 'bg-orange-600 text-white'
                                      : 'text-[var(--dia-muted)] hover:text-[var(--dia-fg)]'
                                  }`}
                                >
                                  {lang === 'cpp'
                                    ? 'C++'
                                    : lang === 'rust'
                                      ? '🦀 Rust'
                                      : 'Python'}
                                </button>
                              ))}
                            </div>

                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleCopyCode(activeSolution.source_code)}
                            >
                              {copied ? 'Copied!' : 'Copy Code'}
                            </Button>
                          </div>

                          <pre className="text-xs font-mono bg-[#09090c] text-orange-100 border border-orange-500/25 p-4 rounded-xl overflow-x-auto max-h-96 overflow-y-auto leading-relaxed">
                            {activeSolution.source_code}
                          </pre>
                        </div>
                      )}
                    </div>
                  </MotionCard>
                )}

                {/* Dry Run & Engineering Context */}
                {(explanationInfo.dry_run ||
                  explanationInfo.optimization_reasoning ||
                  complexityInfo.constraint_compatibility) && (
                  <MotionCard className="p-6 rounded-2xl space-y-4">
                    <h2 className="text-base font-bold text-[var(--dia-fg)]">
                      Dry Run, Complexity &amp; Real-World Engineering
                    </h2>

                    {complexityInfo.constraint_compatibility && (
                      <div className="p-3.5 bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] rounded-xl text-sm text-[var(--dia-fg)]">
                        <span className="font-mono font-semibold text-xs text-[var(--dia-accent)] block mb-0.5">
                          CONSTRAINT FIT
                        </span>
                        {complexityInfo.constraint_compatibility}
                      </div>
                    )}

                    {explanationInfo.optimization_reasoning && (
                      <div>
                        <h3 className="text-[11px] font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1">
                          Optimization Journey
                        </h3>
                        <p className="text-sm text-[var(--dia-fg)]/90 leading-relaxed">
                          {explanationInfo.optimization_reasoning}
                        </p>
                      </div>
                    )}

                    {explanationInfo.dry_run && (
                      <div>
                        <h3 className="text-[11px] font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1.5">
                          Step-by-Step Dry Run
                        </h3>
                        <pre className="bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] p-4 rounded-xl text-xs text-[var(--dia-fg)] font-mono whitespace-pre-wrap leading-relaxed">
                          {explanationInfo.dry_run}
                        </pre>
                      </div>
                    )}

                    {Array.isArray(explanationInfo.real_world_applications) &&
                      explanationInfo.real_world_applications.length > 0 && (
                        <div>
                          <h3 className="text-[11px] font-mono font-semibold uppercase text-[var(--dia-muted)] mb-2">
                            Real-World Software Engineering Applications
                          </h3>
                          <ul className="list-disc list-inside text-sm text-[var(--dia-fg)]/90 space-y-1">
                            {explanationInfo.real_world_applications.map((app: string, i: number) => (
                              <li key={i}>{app}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                  </MotionCard>
                )}
              </>
            )}
          </div>

          {/* DRAGGABLE VERTICAL SPLIT-PANE RESIZER (Desktop lg+) */}
          <div
            data-testid="workspace-resizer"
            onMouseDown={handleSplitMouseDown}
            onDoubleClick={() => setLeftPanePct(62)}
            title="Drag left or right to resize panes (double-click to reset)"
            className="hidden lg:flex w-6 self-stretch cursor-col-resize items-start justify-center pt-24 group shrink-0"
          >
            <div
              className={`w-1.5 h-28 rounded-full transition-all ${
                isDraggingSplit
                  ? 'bg-orange-500 scale-y-110'
                  : 'bg-[var(--dia-border-subtle)] group-hover:bg-[var(--dia-accent)]'
              }`}
            />
          </div>

          {/* RIGHT INTERACTIVE STUDIO & LEARNING TRACKER PANE */}
          <div className="w-full lg:flex-1 min-w-[300px] space-y-6">
            {/* Standalone DIA Pulse Voice Coach Panel (Decoupled from Simulator & Step-Synced!) */}
            <AudioCoachPanel
              problemId={problemId}
              audioExplainer={audioExplainer}
              onAudioLoaded={(audio, traceFromAudio) => {
                setAudioExplainer(audio)
                if (traceFromAudio && !visualTrace) {
                  setVisualTrace(traceFromAudio)
                  setSimStepIdx(0)
                }
              }}
              currentStepIdx={simStepIdx}
              totalSteps={visualTrace?.steps?.length || 0}
              onSelectStep={setSimStepIdx}
              onPauseVisualAutoplay={() => setPauseSimSignal((c) => c + 1)}
            />

            {/* Learning Tracker & Official AC Sync (Zero white boxes!) */}
            <MotionCard className="p-6 rounded-2xl">
              <form onSubmit={handleSaveProgress} className="space-y-4">
                <div>
                  <h2 className="text-base font-bold text-[var(--dia-fg)]">
                    Learning Tracker
                  </h2>
                  <p className="text-xs text-[var(--dia-muted)] mt-0.5">
                    Log your attempt to track independent mastery and schedule spaced revisions.
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1.5">
                    Solve Status
                  </label>
                  <select
                    value={recordStatus}
                    onChange={(e) => setRecordStatus(e.target.value)}
                    className="w-full px-3 py-2 border border-[var(--dia-border)] rounded-lg text-sm outline-none focus:border-[var(--dia-accent)]"
                  >
                    <option value="not_attempted">Not Attempted</option>
                    <option value="attempted_independently">Attempted Independently</option>
                    <option value="solved_with_hints">Solved with Hints</option>
                    <option value="solved_independently">Solved Independently</option>
                    <option value="needs_revision">Needs Revision</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1.5">
                    Confidence Rating ({confidence}/5)
                  </label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setConfidence(n)}
                        className={`py-1.5 rounded-lg text-sm font-mono font-semibold border transition-colors ${
                          confidence === n
                            ? 'bg-orange-600 text-white border-orange-500 shadow-sm'
                            : 'bg-[var(--dia-sub)] text-[var(--dia-fg)] border-[var(--dia-border-subtle)] hover:border-[var(--dia-accent)]'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1.5">
                    Hints Used
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={hintCount}
                    onChange={(e) => setHintCount(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-1.5 border border-[var(--dia-border)] rounded-lg text-sm font-mono outline-none focus:border-[var(--dia-accent)]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1.5">
                    Personal Notes / Key Takeaway
                  </label>
                  <textarea
                    rows={3}
                    value={userNotes}
                    onChange={(e) => setUserNotes(e.target.value)}
                    placeholder="What tripped you up? What invariant makes the optimal approach work?"
                    className="w-full px-3 py-2 border border-[var(--dia-border)] rounded-lg text-xs outline-none focus:border-[var(--dia-accent)]"
                  />
                </div>

                {nextRevisionAt && (
                  <div className="p-2.5 bg-orange-500/10 border border-[var(--dia-border)] rounded-lg text-xs text-[var(--dia-fg)]">
                    Next scheduled review:{' '}
                    <strong className="text-[var(--dia-accent)]">
                      {new Date(nextRevisionAt).toLocaleDateString()}
                    </strong>
                  </div>
                )}

                {saveSuccess && (
                  <div className="p-2.5 bg-emerald-500/15 border border-emerald-500/35 rounded-lg text-xs text-emerald-400 font-medium">
                    {saveSuccess}
                  </div>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  disabled={savingRecord}
                  className="w-full"
                >
                  {savingRecord ? 'Saving...' : 'Save Learning Progress'}
                </Button>

                {/* Official External Platform AC Verification */}
                {problem.platform && (
                  <div className="pt-4 border-t border-[var(--dia-border-subtle)] space-y-2.5">
                    <div className="flex justify-between items-center">
                      <span className="text-[11px] font-mono font-semibold uppercase text-[var(--dia-muted)]">
                        Official {problem.platform} Sync
                      </span>
                      <Link
                        href="/platforms"
                        className="text-[11px] font-mono text-[var(--dia-accent)] hover:underline font-medium"
                      >
                        Manage Handles
                      </Link>
                    </div>

                    {externalVerified ? (
                      <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-400 space-y-1">
                        <div className="font-bold">✓ Official Accepted (AC) Confirmed</div>
                        {externalMeta?.handle && (
                          <div className="text-[var(--dia-fg)]">
                            Handle: <strong>@{externalMeta.handle}</strong>
                          </div>
                        )}
                        {externalMeta?.submission_id && (
                          <div className="text-[var(--dia-fg)]">
                            Submission ID:{' '}
                            <span className="font-mono">{externalMeta.submission_id}</span>
                          </div>
                        )}
                        {externalMeta?.language && (
                          <div className="text-[var(--dia-fg)]">
                            Language: {externalMeta.language}
                          </div>
                        )}
                      </div>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={verifyingAc}
                        onClick={handleVerifyExternalAc}
                        className="w-full border-emerald-500/40 text-emerald-400 hover:border-emerald-400"
                      >
                        {verifyingAc
                          ? `Checking ${problem.platform}...`
                          : `Verify Official AC on ${problem.platform}`}
                      </Button>
                    )}

                    {verifyMessage && (
                      <div
                        className={`p-2.5 rounded-lg text-xs border ${
                          verifyMessage.type === 'ok'
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                            : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                        }`}
                      >
                        {verifyMessage.text}
                      </div>
                    )}
                  </div>
                )}
              </form>
            </MotionCard>

            {/* Next Learning Recommendations */}
            {Array.isArray(recInfo.related_problems) &&
              recInfo.related_problems.length > 0 && (
                <MotionCard className="p-6 rounded-2xl space-y-4">
                  <h2 className="text-base font-bold text-[var(--dia-fg)]">
                    Next Recommended Steps
                  </h2>
                  <div>
                    <h3 className="text-[11px] font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1.5">
                      Related Practice Problems
                    </h3>
                    <ul className="list-disc list-inside text-sm text-[var(--dia-fg)]/90 space-y-1">
                      {recInfo.related_problems.map((rp: string, i: number) => (
                        <li key={i}>{rp}</li>
                      ))}
                    </ul>
                  </div>

                  {Array.isArray(recInfo.next_objectives) &&
                    recInfo.next_objectives.length > 0 && (
                      <div>
                        <h3 className="text-[11px] font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1.5">
                          Learning Objectives
                        </h3>
                        <ul className="list-disc list-inside text-xs text-[var(--dia-muted)] space-y-1">
                          {recInfo.next_objectives.map((obj: string, i: number) => (
                            <li key={i}>{obj}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                </MotionCard>
              )}
          </div>
        </div>
      </div>
    </div>
  )
}
