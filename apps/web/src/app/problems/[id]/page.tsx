'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { Button } from '@/components/Button'
import { MotionCard } from '@/components/MotionCard'
import { AlgorithmVisualizer, VisualTrace, AudioExplainer } from '@/components/AlgorithmVisualizer'
import { get, post } from '@/lib/api'
import { Problem, ProblemAnalysis, Solution, LearningRecord } from '@/types'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'

export default function ProblemDetailPage() {
  const params = useParams()
  const router = useRouter()
  const problemId = params.id as string

  const [problem, setProblem] = useState<Problem | null>(null)
  const [analyses, setAnalyses] = useState<ProblemAnalysis[]>([])
  const [solutions, setSolutions] = useState<Solution[]>([])
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')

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
        setAnalyses(aRes || [])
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
      <div className="min-h-screen bg-gray-50">
        <Navbar />
        <div className="flex justify-center py-24">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      </div>
    )
  }

  if (!problem) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navbar />
        <div className="max-w-xl mx-auto px-6 py-20 text-center">
          <h2 className="text-xl font-bold text-gray-800 mb-2">Problem not found</h2>
          {pageError && <p className="text-red-600 text-sm mb-4">{pageError}</p>}
          <Button variant="primary" href="/problems">
            Back to Problems
          </Button>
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
  const savedVisualTrace = (rawPayload.visual_trace || null) as VisualTrace | null
  const savedAudioExplainer = (rawPayload.audio_explainer || null) as AudioExplainer | null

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

  // Available approach tabs ordered brute_force -> optimized -> optimal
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
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="max-w-6xl mx-auto px-6 py-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between md:items-start gap-4 mb-6">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-3xl font-bold text-gray-900">{problem.title}</h1>
              {problem.platform && (
                <span className="px-2.5 py-0.5 bg-gray-200 text-gray-700 rounded text-xs font-medium capitalize">
                  {problem.platform}
                </span>
              )}
              {problem.difficulty && (
                <span
                  className={`px-2.5 py-0.5 rounded text-xs font-semibold capitalize ${
                    problem.difficulty === 'easy'
                      ? 'bg-green-100 text-green-700'
                      : problem.difficulty === 'medium'
                      ? 'bg-yellow-100 text-yellow-700'
                      : 'bg-red-100 text-red-700'
                  }`}
                >
                  {problem.difficulty}
                </span>
              )}
              {externalVerified && (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-bold">
                  ✓ Verified AC{externalMeta?.handle ? ` (@${externalMeta.handle})` : ''}
                </span>
              )}
            </div>
            {Array.isArray(problem.tags) && problem.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {problem.tags.map((tag, i) => (
                  <span
                    key={i}
                    className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-100 text-xs"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {problem.problem_url && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSubmitOnOriginPlatform}
                className="bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100"
              >
                Submit on {problem.platform || 'Platform'} &#8599;
              </Button>
            )}
            <Button variant="outline" size="sm" href="/problems">
              All Problems
            </Button>
            <Button
              variant="primary"
              onClick={() =>
                router.push(
                  latestAnalysis
                    ? `/problems/${problemId}/analyze?force=true`
                    : `/problems/${problemId}/analyze`
                )
              }
            >
              {latestAnalysis ? 'Re-Analyze with AI' : 'Analyze with AI'}
            </Button>
          </div>
        </div>

        {pageError && (
          <div className="mb-6 p-3 rounded bg-red-50 border border-red-200 text-red-700 text-sm">
            {pageError}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left / Main Column (2/3 width) */}
          <div className="lg:col-span-2 space-y-6">
            {/* Problem Statement */}
            <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900 mb-3">Problem Statement</h2>
              <div className="text-sm text-gray-800 whitespace-pre-wrap leading-relaxed font-sans">
                {problem.description}
              </div>
              {Array.isArray(problem.constraints) && problem.constraints.length > 0 && (
                <div className="mt-4 pt-4 border-t border-gray-100">
                  <h3 className="text-xs font-semibold uppercase text-gray-500 mb-2">
                    Constraints
                  </h3>
                  <ul className="list-disc list-inside text-xs font-mono text-gray-700 space-y-1">
                    {problem.constraints.map((c, idx) => (
                      <li key={idx}>{String(c)}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Interactive Algorithm Visual Simulation Engine (Graph / Tree / Array / DP) */}
            <AlgorithmVisualizer
              problemId={problemId}
              initialTrace={savedVisualTrace}
              initialAudio={savedAudioExplainer}
            />

            {!latestAnalysis ? (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-8 text-center">
                <h3 className="text-lg font-semibold text-blue-900 mb-2">
                  Ready for AI Intelligence Analysis
                </h3>
                <p className="text-sm text-blue-800 mb-4 max-w-lg mx-auto">
                  Run DIA&apos;s 6-agent pipeline to generate progressive hints, DSA pattern classification, Brute-Force &rarr; Optimal Python &amp; C++ implementations, Big-O complexity proofs, and a step-by-step dry run.
                </p>
                <Button
                  variant="primary"
                  onClick={() => router.push(`/problems/${problemId}/analyze`)}
                >
                  Run Full AI Analysis
                </Button>
              </div>
            ) : (
              <>
                {/* Progressive Socratic Hint Ladder */}
                <div className="bg-amber-50/70 p-6 rounded-lg border border-amber-200 shadow-sm">
                  <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 mb-4">
                    <div>
                      <h2 className="text-lg font-semibold text-amber-950">
                        Progressive Socratic Hints
                      </h2>
                      <p className="text-xs text-amber-800">
                        Try solving independently first! Unlock hints one step at a time ({unlockedHints}/3 unlocked).
                      </p>
                    </div>
                    {unlockedHints < 3 && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleUnlockNextHint}
                        className="bg-white border-amber-300 text-amber-900 hover:bg-amber-100"
                      >
                        Unlock Hint {unlockedHints + 1}
                      </Button>
                    )}
                  </div>

                  {unlockedHints > 0 && (
                    <div className="space-y-3">
                      {unlockedHints >= 1 && (
                        <div className="p-3 bg-white rounded border border-amber-200 text-sm">
                          <span className="font-semibold text-amber-900">Hint 1 — Key Observation: </span>
                          <span className="text-gray-700">
                            {observations[0] || probAnalysis.objective || 'Examine how constraints limit nested loops.'}
                          </span>
                        </div>
                      )}
                      {unlockedHints >= 2 && (
                        <div className="p-3 bg-white rounded border border-amber-200 text-sm">
                          <span className="font-semibold text-amber-900">Hint 2 — Pattern &amp; Data Structures: </span>
                          <span className="text-gray-700">
                            Primary pattern is <strong>{primaryPattern || 'N/A'}</strong>
                            {Array.isArray(patternInfo.data_structures) && patternInfo.data_structures.length > 0
                              ? ` using ${patternInfo.data_structures.join(', ')}.`
                              : '.'}
                          </span>
                        </div>
                      )}
                      {unlockedHints >= 3 && (
                        <div className="p-3 bg-white rounded border border-amber-200 text-sm">
                          <span className="font-semibold text-amber-900 block mb-1">
                            Hint 3 — Algorithm Blueprint:
                          </span>
                          {Array.isArray(bestApproachMeta?.algorithm_steps) &&
                          bestApproachMeta.algorithm_steps.length > 0 ? (
                            <ol className="list-decimal list-inside text-gray-700 space-y-1 text-xs">
                              {bestApproachMeta.algorithm_steps.map((st: string, i: number) => (
                                <li key={i}>{st}</li>
                              ))}
                            </ol>
                          ) : (
                            <p className="text-gray-700 text-xs">
                              {explanationInfo.algorithm_explanation || bestApproachMeta?.description}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* AI Analysis & Pattern Detection */}
                <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200 space-y-5">
                  <div className="flex justify-between items-center">
                    <h2 className="text-lg font-semibold text-gray-900">
                      Problem Breakdown &amp; Pattern Classification
                    </h2>
                    <span className="text-xs text-gray-400">
                      {latestAnalysis.provider} · {latestAnalysis.model}
                    </span>
                  </div>

                  {probAnalysis.objective && (
                    <div className="p-4 bg-gray-50 rounded-md border border-gray-100">
                      <h3 className="text-xs font-semibold uppercase text-gray-500 mb-1">Objective</h3>
                      <p className="text-sm text-gray-800">{probAnalysis.objective}</p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 bg-blue-50/70 rounded-md border border-blue-100">
                      <div className="flex justify-between items-center mb-1">
                        <h3 className="text-xs font-semibold uppercase text-blue-900">
                          Primary DSA Pattern
                        </h3>
                        {typeof patternInfo.confidence_score === 'number' && (
                          <span className="text-xs font-semibold text-blue-700">
                            {Math.round(patternInfo.confidence_score * 100)}% confidence
                          </span>
                        )}
                      </div>
                      <p className="text-base font-bold text-blue-900">
                        {primaryPattern || 'N/A'}
                      </p>
                      {Array.isArray(patternInfo.secondary_patterns) &&
                        patternInfo.secondary_patterns.length > 0 && (
                          <p className="text-xs text-blue-700 mt-1">
                            Secondary: {patternInfo.secondary_patterns.join(', ')}
                          </p>
                        )}
                    </div>

                    <div className="p-4 bg-gray-50 rounded-md border border-gray-100">
                      <h3 className="text-xs font-semibold uppercase text-gray-500 mb-1">
                        Candidate Data Structures
                      </h3>
                      <p className="text-sm text-gray-800">
                        {Array.isArray(patternInfo.data_structures) &&
                        patternInfo.data_structures.length > 0
                          ? patternInfo.data_structures.join(', ')
                          : 'Standard primitives'}
                      </p>
                      {Array.isArray(patternInfo.candidate_algorithms) &&
                        patternInfo.candidate_algorithms.length > 0 && (
                          <p className="text-xs text-gray-500 mt-1">
                            Algorithms: {patternInfo.candidate_algorithms.join(', ')}
                          </p>
                        )}
                    </div>
                  </div>

                  {patternInfo.reasoning && (
                    <p className="text-sm text-gray-700">{patternInfo.reasoning}</p>
                  )}

                  {edgeCases.length > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold uppercase text-gray-500 mb-2">
                        Critical Edge Cases
                      </h3>
                      <ul className="list-disc list-inside text-sm text-gray-700 space-y-1">
                        {edgeCases.map((ec, i) => (
                          <li key={i}>{ec}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* 3-Stage Optimal Thinker Journey + Interactive Solution Comparator */}
                {solutions.length > 0 && (
                  <MotionCard className="overflow-hidden">
                    <div className="p-5 border-b border-[var(--dia-border-subtle)] flex flex-wrap justify-between items-center gap-3">
                      <div>
                        <div className="text-[11px] font-mono font-bold uppercase text-[var(--dia-accent)]">
                          Optimal Thinker Progression
                        </div>
                        <h2 className="text-lg font-bold">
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
                      {/* 3-Stage Clickable Cards (Always visible so you learn HOW to think before seeing code!) */}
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
                                  : 'border-[var(--dia-border-subtle)] bg-[var(--dia-sub)] opacity-80 hover:opacity-100'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 mb-1">
                                <span className="text-xs font-extrabold">{stageTitle}</span>
                                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-black/20 text-[var(--dia-accent)] font-bold">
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

                      {/* Active Stage Coaching: Idea + Bottleneck + Optimal Thinker Leap */}
                      {activeSolution && (
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap gap-2 text-xs font-mono">
                              <span className="px-2.5 py-1 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-semibold">
                                Time: {activeSolution.time_complexity || 'N/A'}
                              </span>
                              <span className="px-2.5 py-1 rounded bg-orange-500/15 text-orange-400 border border-orange-500/30 font-semibold">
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
                            <p className="text-sm leading-relaxed">{activeSolution.explanation}</p>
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

                      {/* Gated Code Comparator (Python | C++ | Rust) */}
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
                  <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200 space-y-4">
                    <h2 className="text-lg font-semibold text-gray-900">
                      Dry Run, Complexity &amp; Real-World Engineering
                    </h2>

                    {complexityInfo.constraint_compatibility && (
                      <div className="p-3 bg-blue-50/60 border border-blue-100 rounded text-sm text-gray-800">
                        <span className="font-semibold text-blue-900">Constraint Fit: </span>
                        {complexityInfo.constraint_compatibility}
                      </div>
                    )}

                    {explanationInfo.optimization_reasoning && (
                      <div>
                        <h3 className="text-xs font-semibold uppercase text-gray-500 mb-1">
                          Optimization Journey
                        </h3>
                        <p className="text-sm text-gray-700">
                          {explanationInfo.optimization_reasoning}
                        </p>
                      </div>
                    )}

                    {explanationInfo.dry_run && (
                      <div>
                        <h3 className="text-xs font-semibold uppercase text-gray-500 mb-1">
                          Step-by-Step Dry Run
                        </h3>
                        <pre className="bg-gray-50 border border-gray-200 p-4 rounded text-xs text-gray-800 font-mono whitespace-pre-wrap">
                          {explanationInfo.dry_run}
                        </pre>
                      </div>
                    )}

                    {Array.isArray(explanationInfo.real_world_applications) &&
                      explanationInfo.real_world_applications.length > 0 && (
                        <div>
                          <h3 className="text-xs font-semibold uppercase text-gray-500 mb-2">
                            Real-World Software Engineering Applications
                          </h3>
                          <ul className="list-disc list-inside text-sm text-gray-700 space-y-1">
                            {explanationInfo.real_world_applications.map((app: string, i: number) => (
                              <li key={i}>{app}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Right Sidebar: Learning Progress & Recommendations (1/3 width) */}
          <div className="space-y-6">
            <form
              onSubmit={handleSaveProgress}
              className="bg-white p-6 rounded-lg shadow-sm border border-gray-200 space-y-4"
            >
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Learning Tracker</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Log your attempt to track independent mastery and schedule spaced revisions.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                  Solve Status
                </label>
                <select
                  value={recordStatus}
                  onChange={(e) => setRecordStatus(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                >
                  <option value="not_attempted">Not Attempted</option>
                  <option value="attempted_independently">Attempted Independently</option>
                  <option value="solved_with_hints">Solved with Hints</option>
                  <option value="solved_independently">Solved Independently</option>
                  <option value="needs_revision">Needs Revision</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                  Confidence Rating ({confidence}/5)
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setConfidence(n)}
                      className={`py-1.5 rounded text-sm font-semibold border transition-colors ${
                        confidence === n
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                  Hints Used
                </label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={hintCount}
                  onChange={(e) => setHintCount(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-1.5 border border-gray-300 rounded-md text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                  Personal Notes / Key Takeaway
                </label>
                <textarea
                  rows={3}
                  value={userNotes}
                  onChange={(e) => setUserNotes(e.target.value)}
                  placeholder="What tripped you up? What invariant makes the optimal approach work?"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              {nextRevisionAt && (
                <div className="p-2.5 bg-blue-50 border border-blue-100 rounded text-xs text-blue-800">
                  Next scheduled review:{' '}
                  <strong>{new Date(nextRevisionAt).toLocaleDateString()}</strong>
                </div>
              )}

              {saveSuccess && (
                <div className="p-2.5 bg-green-50 border border-green-200 rounded text-xs text-green-800 font-medium">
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
                <div className="pt-4 border-t border-gray-100 space-y-2.5">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-semibold uppercase text-gray-600">
                      Official {problem.platform} Sync
                    </span>
                    <Link
                      href="/platforms"
                      className="text-[11px] text-blue-600 hover:underline font-medium"
                    >
                      Manage Handles
                    </Link>
                  </div>

                  {externalVerified ? (
                    <div className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
                      <div className="font-bold">
                        ✓ Official Accepted (AC) Confirmed
                      </div>
                      {externalMeta?.handle && (
                        <div>Handle: <strong>@{externalMeta.handle}</strong></div>
                      )}
                      {externalMeta?.submission_id && (
                        <div>Submission ID: <span className="font-mono">{externalMeta.submission_id}</span></div>
                      )}
                      {externalMeta?.language && (
                        <div>Language: {externalMeta.language}</div>
                      )}
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={verifyingAc}
                      onClick={handleVerifyExternalAc}
                      className="w-full border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                    >
                      {verifyingAc
                        ? `Checking ${problem.platform}...`
                        : `Verify Official AC on ${problem.platform}`}
                    </Button>
                  )}

                  {verifyMessage && (
                    <div
                      className={`p-2.5 rounded text-xs ${
                        verifyMessage.type === 'ok'
                          ? 'bg-green-50 text-green-800 border border-green-200'
                          : 'bg-amber-50 text-amber-900 border border-amber-200'
                      }`}
                    >
                      {verifyMessage.text}
                    </div>
                  )}
                </div>
              )}
            </form>

            {/* Next Learning Recommendations */}
            {(Array.isArray(recInfo.related_problems) && recInfo.related_problems.length > 0) && (
              <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200 space-y-4">
                <h2 className="text-lg font-semibold text-gray-900">Next Recommended Steps</h2>
                <div>
                  <h3 className="text-xs font-semibold uppercase text-gray-500 mb-1.5">
                    Related Practice Problems
                  </h3>
                  <ul className="list-disc list-inside text-sm text-gray-700 space-y-1">
                    {recInfo.related_problems.map((rp: string, i: number) => (
                      <li key={i}>{rp}</li>
                    ))}
                  </ul>
                </div>

                {Array.isArray(recInfo.next_objectives) && recInfo.next_objectives.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold uppercase text-gray-500 mb-1.5">
                      Learning Objectives
                    </h3>
                    <ul className="list-disc list-inside text-xs text-gray-600 space-y-1">
                      {recInfo.next_objectives.map((obj: string, i: number) => (
                        <li key={i}>{obj}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
