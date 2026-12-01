'use client'

import { useState } from 'react'
import { MotionCard } from '@/components/MotionCard'
import { Button } from '@/components/Button'
import { post } from '@/lib/api'
import { useAuth } from '@/hooks/useAuth'
import { Code2, Compass, Eye, Headphones, RotateCcw, Sparkles, X } from 'lucide-react'

const TOUR_STEPS = [
  {
    title: '1. Honest Brute Force → Optimal Code Shield',
    desc: 'All 3 solutions (Brute Force, Better, Optimal in Python/C++/Rust) start frosted/blurred so you test your intuition first—reveal one tier at a time and re-blur anytime.',
    icon: Eye,
    actionLabel: 'Browse Your Problems',
    href: '/problems',
  },
  {
    title: '2. Interactive Visual State Machine',
    desc: 'Play, scrub, or inspect every node/cell in Arrays, Trees, Graphs, and 2D DP Grids—plus test your own custom inputs and answer checkpoint quizzes.',
    icon: Compass,
    actionLabel: 'Try Free Interactive Guides',
    href: '/explore',
  },
  {
    title: '3. DIA Pulse 2-Speaker Voice Coach',
    desc: 'Listen to Alex & Maya walk through the optimal invariant on the go with 1x–1.5x speed controls synced directly to visual steps.',
    icon: Headphones,
    actionLabel: 'Open Starter Walkthrough',
    href: '/problems',
  },
  {
    title: '4. 9-Language IDE + 1-Click Local OS Kernel',
    desc: 'Execute JS/TS/Python directly in browser WASM, run edge-case Stress Tests & Big-O Profiler benchmarks, or click Connect Kernel to use native g++ / rustc / python.',
    icon: Code2,
    actionLabel: 'Open Code Editor',
    href: '/playground',
  },
  {
    title: '5. Adaptive SM-2 Spaced Revisions',
    desc: 'Rate confidence (1–5) after solving and let DIA schedule due dates using adaptive ease factors—syncing verified AC solves from 4 judges.',
    icon: RotateCcw,
    actionLabel: 'View Revision Queue',
    href: '/revisions',
  },
]

export function OnboardingTour({ onDone }: { onDone?: () => void }) {
  const { user, refreshUser } = useAuth()
  const [stepIdx, setStepIdx] = useState(0)
  const [dismissed, setDismissed] = useState(() => {
    if (typeof window === 'undefined') return false
    return window.localStorage.getItem('dia_onboarding_done') === '1'
  })

  if (dismissed || (user?.onboarding_completed_at && !onDone)) {
    return null
  }

  const current = TOUR_STEPS[stepIdx]
  const Icon = current.icon

  async function markComplete() {
    setDismissed(true)
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('dia_onboarding_done', '1')
    }
    try {
      const token = localStorage.getItem('dia_token')
      if (token) {
        const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8001'
        await fetch(`${API_URL}/api/v1/auth/privacy`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ onboarding_completed: true }),
        })
        await refreshUser()
      }
    } catch {
      // Ignore offline/demo persistence failure
    }
    onDone?.()
  }

  // Note: avoid unused post import warning
  void post

  return (
    <MotionCard className="p-5 sm:p-6 mb-7 border-[var(--dia-accent)]/40" data-testid="onboarding-tour">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase text-[var(--dia-accent)]">
          <Sparkles className="w-4 h-4" />
          <span>Interactive Arena Quick-Start · Step {stepIdx + 1} of {TOUR_STEPS.length}</span>
        </div>
        <button
          type="button"
          onClick={() => void markComplete()}
          aria-label="Skip quick-start tour"
          className="text-xs font-mono text-[var(--dia-muted)] hover:text-[var(--dia-fg)] inline-flex items-center gap-1"
        >
          <X className="w-3.5 h-3.5" />
          <span>Skip Tour</span>
        </button>
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border)] text-[var(--dia-accent)] shrink-0">
            <Icon className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[var(--dia-fg)]">{current.title}</h2>
            <p className="text-xs text-[var(--dia-muted)] leading-relaxed mt-1 max-w-2xl">
              {current.desc}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" href={current.href}>
            {current.actionLabel}
          </Button>
          {stepIdx > 0 && (
            <Button variant="ghost" size="sm" onClick={() => setStepIdx((i) => i - 1)}>
              Back
            </Button>
          )}
          {stepIdx < TOUR_STEPS.length - 1 ? (
            <Button variant="primary" size="sm" onClick={() => setStepIdx((i) => i + 1)}>
              Next Step →
            </Button>
          ) : (
            <Button variant="primary" size="sm" onClick={() => void markComplete()}>
              Finish Tour ✓
            </Button>
          )}
        </div>
      </div>

      <div className="flex gap-1.5 mt-4">
        {TOUR_STEPS.map((s, idx) => (
          <button
            key={s.title}
            type="button"
            aria-label={`Jump to step ${idx + 1}`}
            onClick={() => setStepIdx(idx)}
            className={`h-1.5 flex-1 rounded-full transition-colors ${
              idx <= stepIdx ? 'bg-[var(--dia-accent-strong)]' : 'bg-[var(--dia-sub)]'
            }`}
          />
        ))}
      </div>
    </MotionCard>
  )
}
