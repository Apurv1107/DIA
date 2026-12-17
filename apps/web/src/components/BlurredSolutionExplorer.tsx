'use client'

import { useState } from 'react'
import { MotionCard } from './MotionCard'
import { Button } from './Button'
import { Solution } from '@/types'
import {
  ArrowRight,
  Check,
  Code2,
  Copy,
  Eye,
  EyeOff,
  Lightbulb,
  Lock,
  Search,
  Sparkles,
} from 'lucide-react'

const APPROACH_ORDER = ['brute_force', 'optimized', 'optimal']

const STAGE_META: Record<string, { label: string; short: string }> = {
  brute_force: { label: '1. Brute Force', short: 'Brute Force' },
  optimized: { label: '2. Better / Optimized', short: 'Better / Optimized' },
  optimal: { label: '3. Optimal Thinker', short: 'Optimal' },
}

function formatComplexity(raw?: string | null): string {
  if (!raw) return ''
  return raw
    .replace(/\\log_?2\b/g, 'log2')
    .replace(/\\log\b/g, 'log')
    .replace(/\\cdot/g, '·')
    .replace(/\\times/g, '×')
    .replace(/\\alpha\b/g, 'α')
    .replace(/\\le\b/g, '<=')
    .replace(/\\ge\b/g, '>=')
    .replace(/\\sqrt/g, 'sqrt')
    .replace(/\$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function isGenericOptimalBanner(text?: string | null): boolean {
  return !text || /^optimal bound reached\.?$/i.test(text.trim())
}

export function BlurredSolutionExplorer({
  solutions,
  approachesMeta = [],
  onLoadIntoEditor,
  onRevealCode,
  lockedStages = [],
}: {
  solutions: Solution[]
  approachesMeta?: Array<Record<string, any>>
  onLoadIntoEditor?: (code: string, language: 'python' | 'cpp' | 'rust') => void
  onRevealCode?: (approachType: string) => void
  lockedStages?: string[]
}) {
  const availableApproaches = Array.from(
    new Set(solutions.map((s) => s.approach_type))
  ).sort((a, b) => {
    const ia = APPROACH_ORDER.indexOf(a)
    const ib = APPROACH_ORDER.indexOf(b)
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
  })

  const [selectedApproach, setSelectedApproach] = useState<string>(
    availableApproaches[0] || 'brute_force'
  )
  const [selectedLang, setSelectedLang] = useState<'python' | 'cpp' | 'rust'>('python')
  // Per-stage visibility state: ALL stages start strictly blurred (false)!
  const [revealedStages, setRevealedStages] = useState<Record<string, boolean>>({})
  const [peekedOnce, setPeekedOnce] = useState<Record<string, boolean>>({})
  const [copied, setCopied] = useState(false)

  if (!solutions || solutions.length === 0) return null

  const activeApproach = availableApproaches.includes(selectedApproach)
    ? selectedApproach
    : availableApproaches[0]

  const activeSolution =
    solutions.find(
      (s) => s.approach_type === activeApproach && s.language === selectedLang
    ) ||
    solutions.find((s) => s.approach_type === activeApproach) ||
    solutions[0]

  const activeApproachMeta = approachesMeta.find(
    (a) => a.approach_type === activeSolution?.approach_type
  )

  const isStageLocked = lockedStages.includes(activeApproach)
  const isRevealed = Boolean(revealedStages[activeApproach]) && !isStageLocked
  const stageMeta = STAGE_META[activeApproach] || {
    label: activeApproach,
    short: activeApproach,
  }

  function handleRevealStage(stage: string) {
    setRevealedStages((prev) => ({ ...prev, [stage]: true }))
    if (!peekedOnce[stage]) {
      setPeekedOnce((prev) => ({ ...prev, [stage]: true }))
      onRevealCode?.(stage)
    }
  }

  function handleReblurStage(stage: string) {
    setRevealedStages((prev) => ({ ...prev, [stage]: false }))
  }

  async function handleCopyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard blocked
    }
  }

  const supportedLangs = (['python', 'cpp', 'rust'] as const).filter(
    (lang) => lang !== 'rust' || solutions.some((s) => s.language === 'rust')
  )

  return (
    <MotionCard className="rounded-2xl overflow-hidden" data-testid="blurred-solution-explorer">
      {/* Header */}
      <div className="p-5 border-b border-[var(--dia-border-subtle)] flex flex-wrap justify-between items-center gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase text-[var(--dia-accent)]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Optimal Thinker Progression</span>
          </div>
          <h2 className="text-lg font-bold text-[var(--dia-fg)] mt-0.5">
            Brute Force &rarr; Better &rarr; Optimal Journey
          </h2>
          <p className="text-xs text-[var(--dia-muted)]">
            All 3 stages stay blurred by default so you only peek when you choose to check a hint or compare implementations.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] text-[var(--dia-muted)]">
            <Lock className="w-3 h-3 text-[var(--dia-accent)]" />
            {Object.values(revealedStages).filter(Boolean).length}/{availableApproaches.length} Unblurred
          </span>
        </div>
      </div>

      <div className="p-5 space-y-5">
        {/* 3-Stage Clickable Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {availableApproaches.map((appType, idx) => {
            const meta = approachesMeta.find((a) => a.approach_type === appType) || {}
            const sampleSol = solutions.find((s) => s.approach_type === appType)
            const isSelected = activeApproach === appType
            const stageRevealed = Boolean(revealedStages[appType])
            const stagePeeked = Boolean(peekedOnce[appType])
            const title =
              STAGE_META[appType]?.label || `${idx + 1}. ${appType.replace(/_/g, ' ')}`

            return (
              <button
                key={appType}
                type="button"
                data-testid={`stage-tab-${appType}`}
                onClick={() => setSelectedApproach(appType)}
                className={`text-left p-3.5 rounded-xl border transition-all ${
                  isSelected
                    ? 'border-[var(--dia-accent)] bg-[var(--dia-sub)] shadow-sm ring-1 ring-[var(--dia-accent)]/40'
                    : 'border-[var(--dia-border-subtle)] bg-[var(--dia-sub)] opacity-80 hover:opacity-100'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-xs font-bold text-[var(--dia-fg)] inline-flex items-center gap-1.5">
                    {title}
                    {stageRevealed ? (
                      <Eye className="w-3 h-3 text-[var(--dia-secondary)]" />
                    ) : (
                      <Lock className="w-3 h-3 text-[var(--dia-muted)]" />
                    )}
                  </span>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[var(--dia-surface-solid)] text-[var(--dia-accent)] font-bold">
                    {formatComplexity(sampleSol?.time_complexity || meta.time_complexity) || 'O(?)'}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--dia-muted)] line-clamp-2">
                  {meta.description || sampleSol?.explanation || 'Click to inspect this stage'}
                </p>
                {stagePeeked && (
                  <span className="inline-block mt-1.5 text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--dia-accent)]/15 text-[var(--dia-accent)]">
                    Peeked
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Active Stage Intuition + Bottleneck + Optimal Thinker Leap */}
        {activeSolution && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2 text-xs font-mono">
                <span className="px-2.5 py-1 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-semibold">
                  Time: {formatComplexity(activeSolution.time_complexity) || 'N/A'}
                </span>
                <span className="px-2.5 py-1 rounded-md bg-[var(--dia-sub)] text-[var(--dia-accent)] border border-[var(--dia-border)] font-semibold">
                  Space: {formatComplexity(activeSolution.space_complexity) || 'N/A'}
                </span>
              </div>

              {availableApproaches.indexOf(activeApproach) < availableApproaches.length - 1 && (
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    const nextIdx = availableApproaches.indexOf(activeApproach) + 1
                    if (availableApproaches[nextIdx]) {
                      setSelectedApproach(availableApproaches[nextIdx])
                    }
                  }}
                >
                  <span>Level Up to Next Stage</span>
                  <ArrowRight className="w-3.5 h-3.5" />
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
                <div className="inline-flex items-center gap-1.5 font-mono font-bold text-rose-400 mb-1">
                  <Search className="w-3.5 h-3.5" />
                  <span>
                    {activeApproach === 'optimal'
                      ? 'WHY THIS HITS OPTIMAL BOUND'
                      : 'BOTTLENECK AT THIS STAGE'}
                  </span>
                </div>
                <p className="text-[var(--dia-muted)]">
                  {(activeApproach === 'optimal' && isGenericOptimalBanner(activeApproachMeta?.bottleneck)
                    ? activeApproachMeta?.trade_offs
                    : activeApproachMeta?.bottleneck) ||
                    activeApproachMeta?.trade_offs ||
                    'Matches the tightest asymptotic time/space bound allowed by problem constraints.'}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] leading-relaxed">
                <div className="inline-flex items-center gap-1.5 font-mono font-bold text-[var(--dia-secondary)] mb-1">
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span>
                    {activeApproach === 'optimal'
                      ? 'WHEN TO RECOGNIZE THIS PATTERN'
                      : 'HOW AN OPTIMAL THINKER LEVELS UP'}
                  </span>
                </div>
                <p className="text-[var(--dia-muted)]">
                  {(activeApproach === 'optimal' && isGenericOptimalBanner(activeApproachMeta?.mental_leap)
                    ? activeSolution.correctness_notes
                    : activeApproachMeta?.mental_leap) ||
                    activeSolution.correctness_notes ||
                    'Identify the core problem invariant that eliminates redundant state checks.'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Per-Stage Blurred Code Panel */}
        {activeSolution && (
          <div className="pt-3 border-t border-[var(--dia-border-subtle)] space-y-3">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div className="flex gap-1.5 bg-[var(--dia-sub)] p-1 rounded-lg border border-[var(--dia-border-subtle)]">
                {supportedLangs.map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setSelectedLang(lang)}
                    className={`px-3 py-1 rounded text-xs font-mono font-semibold transition-colors ${
                      selectedLang === lang
                        ? 'bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)]'
                        : 'text-[var(--dia-muted)] hover:text-[var(--dia-fg)]'
                    }`}
                  >
                    {lang === 'cpp' ? 'C++' : lang === 'rust' ? 'Rust' : 'Python'}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isRevealed ? (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      data-testid="reblur-code-btn"
                      onClick={() => handleReblurStage(activeApproach)}
                    >
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Re-Blur Code</span>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleCopyCode(activeSolution.source_code)}
                    >
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? 'Copied' : 'Copy Code'}</span>
                    </Button>
                    {onLoadIntoEditor && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() =>
                          onLoadIntoEditor(
                            activeSolution.source_code,
                            (activeSolution.language as 'python' | 'cpp' | 'rust') || selectedLang
                          )
                        }
                      >
                        <Code2 className="w-3.5 h-3.5" />
                        <span>Load in Editor</span>
                      </Button>
                    )}
                  </>
                ) : isStageLocked ? (
                  <Button variant="primary" size="sm" href="/login">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Sign In to Unlock {stageMeta.short}</span>
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    data-testid="reveal-code-header-btn"
                    onClick={() => handleRevealStage(activeApproach)}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Reveal {stageMeta.short} Code</span>
                  </Button>
                )}
              </div>
            </div>

            <div className="relative rounded-xl overflow-hidden border border-[var(--dia-border)]">
              <pre
                data-testid={`solution-code-${activeApproach}`}
                className={`text-xs font-mono bg-[#09090d] text-zinc-100 p-4 overflow-x-auto max-h-96 overflow-y-auto leading-relaxed transition-all duration-200 ${
                  isRevealed
                    ? 'filter-none select-text'
                    : 'blur-[9px] select-none pointer-events-none opacity-65'
                }`}
              >
                {activeSolution.source_code}
              </pre>

              {!isRevealed && (
                <div
                  data-testid={`blur-shield-${activeApproach}`}
                  className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-black/45"
                >
                  <div className="p-4 rounded-2xl bg-[var(--dia-surface-solid)] border border-[var(--dia-border)] shadow-xl max-w-sm space-y-3">
                    <div className="w-9 h-9 rounded-full bg-[var(--dia-sub)] border border-[var(--dia-border)] flex items-center justify-center mx-auto text-[var(--dia-accent)]">
                      <Lock className="w-4 h-4" />
                    </div>
                    {isStageLocked ? (
                      <>
                        <div>
                          <h3 className="text-sm font-bold text-[var(--dia-fg)]">
                            {stageMeta.short} Solution Requires Account
                          </h3>
                          <p className="text-xs text-[var(--dia-muted)] mt-1">
                            Guest preview includes Brute Force reference. Sign in free to unblur {stageMeta.short} solutions across Python, C++, and Rust.
                          </p>
                        </div>
                        <div className="flex gap-2 justify-center">
                          <Button variant="primary" size="sm" href="/register">
                            Create Free Account
                          </Button>
                          <Button variant="outline" size="sm" href="/login">
                            Sign In
                          </Button>
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <h3 className="text-sm font-bold text-[var(--dia-fg)]">
                            {stageMeta.short} Code Protected
                          </h3>
                          <p className="text-xs text-[var(--dia-muted)] mt-1">
                            Try coding it yourself first! Reveal this stage anytime if you want a hint or reference check.
                          </p>
                        </div>
                        <Button
                          variant="primary"
                          size="sm"
                          data-testid="reveal-code-btn"
                          onClick={() => handleRevealStage(activeApproach)}
                          className="w-full"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Reveal {stageMeta.short} Code</span>
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </MotionCard>
  )
}
