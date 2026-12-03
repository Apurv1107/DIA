'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { patch } from '@/lib/api'
import { useAuth } from '@/hooks/useAuth'
import { Button } from '@/components/Button'
import { MotionCard } from '@/components/MotionCard'
import { ArrowLeft, ArrowRight, CheckCircle2, MapPin, Sparkles, X } from 'lucide-react'

interface TourStep {
  selector: string
  title: string
  desc: string
}

interface PageTourConfig {
  key: string
  label: string
  steps: TourStep[]
}

const PAGE_TOURS: Array<{ match: (path: string) => boolean; config: PageTourConfig }> = [
  {
    match: (p) => p === '/dashboard',
    config: {
      key: 'dashboard',
      label: 'Dashboard Tour',
      steps: [
        {
          selector: '[data-tour="dash-import"]',
          title: '1. Import or Jump Into Code',
          desc: 'Click here to import any LeetCode, Codeforces, CodeChef, or GeeksforGeeks question by URL or paste your own custom prompt.',
        },
        {
          selector: '[data-tour="dash-kpis"]',
          title: '2. Track Independent Mastery',
          desc: 'Monitor total study problems, solo solves (zero hints), Official Verified ACs, due SM-2 revisions, and independence rate here.',
        },
        {
          selector: '[data-tour="dash-revisions"]',
          title: '3. Spaced-Repetition Review Queue',
          desc: 'Problems scheduled for memory reinforcement appear here. Click Review on any item to jump straight back into practice.',
        },
        {
          selector: '[data-tour="dash-judges"]',
          title: '4. Verified Coding Judge Handles',
          desc: 'Link your coding profiles here so DIA can verify Official Accepted (AC) submissions cleanly on your recruiter portfolio.',
        },
        {
          selector: '[data-tour="dash-launchpad"]',
          title: '5. Quick Studio Launchpad',
          desc: 'Jump directly into Visualizers, Multi-Language Code Editor, Pattern Guides, or Cheat Sheets from these cards.',
        },
      ],
    },
  },
  {
    match: (p) => p === '/problems',
    config: {
      key: 'problems',
      label: 'Problems Tour',
      steps: [
        {
          selector: '[data-tour="problems-search"]',
          title: '1. Search & Filter Study Nodes',
          desc: 'Filter problems by title, DSA tag, judge platform, or Easy/Medium/Hard difficulty right here.',
        },
        {
          selector: '[data-tour="problems-import"]',
          title: '2. Import a New Problem',
          desc: 'Click Import Problem to add a question from LeetCode, Codeforces, CodeChef, or GFG and start AI analysis.',
        },
        {
          selector: '[data-tour="problems-grid"]',
          title: '3. Open Any Problem Studio',
          desc: 'Click any card here to enter its split-pane Practice IDE, 5-Rung Hint Ladder, Visual Simulator, and Voice Coach.',
        },
      ],
    },
  },
  {
    match: (p) => p.startsWith('/problems/') && !p.endsWith('/analyze') && !p.endsWith('/new'),
    config: {
      key: 'problem_detail',
      label: 'Problem Workspace Tour',
      steps: [
        {
          selector: '[data-testid="mode-practice-btn"]',
          title: '1. Practice vs Study Mode',
          desc: 'Switch between Practice Mode (split-pane Code Editor alongside the problem) and full-width Study Mode here.',
        },
        {
          selector: '[data-testid="algorithm-visualizer"]',
          title: '2. Interactive Visual State Machine',
          desc: 'Use Play / Next controls or click any node, pointer, or DP cell here to inspect how the optimal algorithm evolves.',
        },
        {
          selector: '[data-tour="hint-ladder"]',
          title: '3. 5-Rung Socratic Hint Ladder',
          desc: 'Unlock hints one rung at a time (Observation → Pattern → Invariant → Steps → Edge Cases) before peeking at full code.',
        },
        {
          selector: '[data-testid="blurred-solution-explorer"]',
          title: '4. Blurred 3-Stage Solution Shield',
          desc: 'Brute Force, Better, and Optimal code stay frosted by default. Click Reveal when ready, or load code straight into the editor.',
        },
        {
          selector: '[data-testid="code-editor-workspace"]',
          title: '5. Solve, Test & Submit Live',
          desc: 'Write code here in 9 languages, pair your Local OS Kernel in 1 click, run Stress Tests, or submit straight to the judge.',
        },
      ],
    },
  },
  {
    match: (p) => p === '/playground',
    config: {
      key: 'playground',
      label: 'Code Editor Tour',
      steps: [
        {
          selector: '[data-tour="playground-snippets"]',
          title: '1. Quick-Load Algorithm Templates',
          desc: 'Click any starter card here to drop working DSA code into the editor.',
        },
        {
          selector: '[data-testid="editor-language-select"]',
          title: '2. Pick Any of 9 Languages',
          desc: 'Choose Python, JavaScript, TypeScript, C++, C, Rust, Java, Go, or GDScript here.',
        },
        {
          selector: '[data-testid="connect-kernel-btn"]',
          title: '3. Run In-Browser or Connect Local OS Kernel',
          desc: 'Click Connect Kernel for 1-click native compilation (g++, rustc, javac, go, python3), or Run Local for browser WASM execution.',
        },
        {
          selector: '[data-tour="editor-console-tabs"]',
          title: '4. Stdin, Stress Test & Kernel Tabs',
          desc: 'Switch here to supply Custom Stdin, run 5 Adversarial Edge Cases, profile Big-O scaling, or view the 10s Kernel setup command.',
        },
      ],
    },
  },
  {
    match: (p) => p === '/visualizers',
    config: {
      key: 'visualizers',
      label: 'Visualizers Tour',
      steps: [
        {
          selector: '[data-tour="vis-engines"]',
          title: '1. Pick a State-Machine Engine',
          desc: 'Switch between Array Two Pointers, Graph Dijkstra, Binary Search Tree, and 2D DP Grid right here.',
        },
        {
          selector: '[data-tour="vis-inputs"]',
          title: '2. Customize Inputs Live',
          desc: 'Edit arrays, weighted edges, BST insertion order, or DP strings here to regenerate every step deterministically.',
        },
        {
          selector: '[data-testid="algorithm-visualizer"]',
          title: '3. Step, Scrub & Inspect States',
          desc: 'Click Play / Prev / Next or tap nodes, array bars, and DP cells inside this canvas to inspect invariants.',
        },
      ],
    },
  },
  {
    match: (p) => p === '/explore',
    config: {
      key: 'explore',
      label: 'Explore Guides Tour',
      steps: [
        {
          selector: '[data-tour="explore-guides"]',
          title: '1. Select a Curated Pattern Guide',
          desc: 'Pick a classic interview problem here to walk through its pattern family and complexity trade-offs.',
        },
        {
          selector: '[data-tour="explore-hints"]',
          title: '2. Reveal Progressive Socratic Hints',
          desc: 'Unlock hints rung by rung before looking at implementations so you practice spotting the key clue.',
        },
        {
          selector: '[data-testid="blurred-solution-explorer"]',
          title: '3. Unblur & Load Reference Code',
          desc: 'Switch Brute Force → Better → Optimal across Python, C++, and Rust, then load into the live sandbox.',
        },
        {
          selector: '[data-testid="code-editor-workspace"]',
          title: '4. Practice Side-by-Side Live',
          desc: 'Edit your solution here and click Run Local (or Connect Kernel) to verify outputs immediately.',
        },
      ],
    },
  },
]

export function hasSpotlightTourForPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false
  return PAGE_TOURS.some((entry) => entry.match(pathname))
}

interface SpotlightRect {
  top: number
  left: number
  width: number
  height: number
}

export function SpotlightGuide() {
  const pathname = usePathname() || ''
  const { user, loading: authLoading, refreshUser } = useAuth()

  const tourConfig = PAGE_TOURS.find((entry) => entry.match(pathname))?.config || null
  const [active, setActive] = useState(false)
  const [availableSteps, setAvailableSteps] = useState<TourStep[]>([])
  const [stepIdx, setStepIdx] = useState(0)
  const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null)
  const lastScrolledSelectorRef = useRef<string>('')

  const collectAvailableSteps = useCallback((cfg: PageTourConfig | null): TourStep[] => {
    if (!cfg || typeof document === 'undefined') return []
    return cfg.steps.filter((s) => {
      const el = document.querySelector(s.selector)
      if (!el) return false
      const r = el.getBoundingClientRect()
      return r.width > 0 && r.height > 0
    })
  }, [])

  const measureCurrentStep = useCallback(
    (shouldScroll = false) => {
      if (!active || availableSteps.length === 0) return
      const step = availableSteps[Math.min(stepIdx, availableSteps.length - 1)]
      if (!step) return
      const el = document.querySelector(step.selector)
      if (!el) return

      if (shouldScroll && lastScrolledSelectorRef.current !== step.selector) {
        lastScrolledSelectorRef.current = step.selector
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' })
      }

      const rect = el.getBoundingClientRect()
      const pad = 6
      setTargetRect({
        top: Math.max(4, rect.top - pad),
        left: Math.max(4, rect.left - pad),
        width: rect.width + pad * 2,
        height: rect.height + pad * 2,
      })
    },
    [active, availableSteps, stepIdx]
  )

  // Reset on route change & auto-launch once per page for newly onboarded users
  useEffect(() => {
    setActive(false)
    setTargetRect(null)
    lastScrolledSelectorRef.current = ''

    if (!tourConfig || authLoading || !user) return
    if (user.onboarding_completed_at) return
    if (typeof window === 'undefined') return
    if (window.localStorage.getItem('dia_tour_auto_off') === '1') return
    if (window.localStorage.getItem(`dia_tour_seen_${tourConfig.key}`) === '1') return

    const timer = window.setTimeout(() => {
      const matched = collectAvailableSteps(tourConfig)
      if (matched.length > 0) {
        setAvailableSteps(matched)
        setStepIdx(0)
        setActive(true)
      }
    }, 650)

    return () => window.clearTimeout(timer)
  }, [pathname, tourConfig, authLoading, user, collectAvailableSteps])

  // On-demand manual trigger via Navbar "? Guide" button
  useEffect(() => {
    const onManualStart = () => {
      if (!tourConfig) return
      const matched = collectAvailableSteps(tourConfig)
      if (matched.length === 0) return
      lastScrolledSelectorRef.current = ''
      setAvailableSteps(matched)
      setStepIdx(0)
      setActive(true)
    }
    window.addEventListener('dia-start-page-tour', onManualStart)
    return () => window.removeEventListener('dia-start-page-tour', onManualStart)
  }, [tourConfig, collectAvailableSteps])

  // Track highlighted element geometry during scroll, resize & smooth-scroll settle
  useEffect(() => {
    if (!active) return
    measureCurrentStep(true)
    const settleTimer = window.setTimeout(() => measureCurrentStep(false), 380)

    const onUpdate = () => measureCurrentStep(false)
    window.addEventListener('scroll', onUpdate, true)
    window.addEventListener('resize', onUpdate)

    return () => {
      window.clearTimeout(settleTimer)
      window.removeEventListener('scroll', onUpdate, true)
      window.removeEventListener('resize', onUpdate)
    }
  }, [active, stepIdx, measureCurrentStep])

  const closeTour = useCallback(
    async (disableAutoFuture: boolean) => {
      setActive(false)
      setTargetRect(null)
      if (typeof window !== 'undefined') {
        if (tourConfig) {
          window.localStorage.setItem(`dia_tour_seen_${tourConfig.key}`, '1')
        }
        if (disableAutoFuture) {
          window.localStorage.setItem('dia_tour_auto_off', '1')
          window.localStorage.setItem('dia_onboarding_done', '1')
        }
      }
      if (disableAutoFuture && user) {
        try {
          await patch('/api/v1/auth/privacy', { onboarding_completed: true })
          await refreshUser()
        } catch {
          // ignore network failures on tour dismiss
        }
      }
    },
    [tourConfig, user, refreshUser]
  )

  // Keyboard navigation
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        void closeTour(false)
      } else if (e.key === 'ArrowRight') {
        if (stepIdx < availableSteps.length - 1) setStepIdx((i) => i + 1)
        else void closeTour(true)
      } else if (e.key === 'ArrowLeft' && stepIdx > 0) {
        setStepIdx((i) => i - 1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, stepIdx, availableSteps.length, closeTour])

  if (!active || !tourConfig || availableSteps.length === 0 || !targetRect) {
    return null
  }

  const currentStep = availableSteps[Math.min(stepIdx, availableSteps.length - 1)]
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800
  const cardWidth = Math.min(370, vw - 24)
  const spaceBelow = vh - (targetRect.top + targetRect.height)
  const placeBelow = spaceBelow >= 225 || targetRect.top < 220

  const cardLeft = Math.max(12, Math.min(vw - cardWidth - 12, targetRect.left))
  const cardTop = placeBelow
    ? Math.min(vh - 220, targetRect.top + targetRect.height + 14)
    : Math.max(12, targetRect.top - 220)

  const rightStart = targetRect.left + targetRect.width
  const bottomStart = targetRect.top + targetRect.height

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tourConfig.label}
      data-testid="spotlight-guide"
      className="fixed inset-0 z-[110] pointer-events-none"
    >
      {/* 4 dark spotlight scrims framing the target element cleanly */}
      <div
        onClick={() => void closeTour(false)}
        style={{ top: 0, left: 0, right: 0, height: Math.max(0, targetRect.top) }}
        className="fixed bg-black/60 backdrop-blur-[1px] pointer-events-auto"
      />
      <div
        onClick={() => void closeTour(false)}
        style={{ top: Math.max(0, bottomStart), left: 0, right: 0, bottom: 0 }}
        className="fixed bg-black/60 backdrop-blur-[1px] pointer-events-auto"
      />
      <div
        onClick={() => void closeTour(false)}
        style={{
          top: Math.max(0, targetRect.top),
          left: 0,
          width: Math.max(0, targetRect.left),
          height: targetRect.height,
        }}
        className="fixed bg-black/60 backdrop-blur-[1px] pointer-events-auto"
      />
      <div
        onClick={() => void closeTour(false)}
        style={{
          top: Math.max(0, targetRect.top),
          left: rightStart,
          right: 0,
          height: targetRect.height,
        }}
        className="fixed bg-black/60 backdrop-blur-[1px] pointer-events-auto"
      />

      {/* Glowing Highlight Ring around active target */}
      <div
        style={{
          top: targetRect.top,
          left: targetRect.left,
          width: targetRect.width,
          height: targetRect.height,
        }}
        className="fixed rounded-xl border-2 border-[var(--dia-accent)] shadow-[0_0_0_4px_rgba(234,88,12,0.28)] transition-all duration-200 pointer-events-none"
      >
        <span className=" -top-3 left-3 absolute inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)] font-mono text-[10px] font-bold shadow">
          <MapPin className="w-2.5 h-2.5" />
          <span>HERE</span>
        </span>
      </div>

      {/* Anchored Guide Tooltip Card */}
      <div
        style={{ top: cardTop, left: cardLeft, width: cardWidth }}
        className="fixed pointer-events-auto transition-all duration-200"
      >
        <MotionCard className="p-4 rounded-2xl border-[var(--dia-accent)] shadow-2xl space-y-3 bg-[var(--dia-surface-solid)]">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase text-[var(--dia-accent)]">
              <Sparkles className="w-3 h-3" />
              <span>
                {tourConfig.label} · {stepIdx + 1}/{availableSteps.length}
              </span>
            </span>
            <button
              type="button"
              onClick={() => void closeTour(true)}
              className="text-[11px] font-mono text-[var(--dia-muted)] hover:text-[var(--dia-fg)] inline-flex items-center gap-1"
            >
              <X className="w-3 h-3" />
              <span>Skip Tour</span>
            </button>
          </div>

          <div>
            <h3 className="text-sm font-bold text-[var(--dia-fg)]">{currentStep.title}</h3>
            <p className="text-xs text-[var(--dia-muted)] mt-1 leading-relaxed">
              {currentStep.desc}
            </p>
          </div>

          <div className="flex gap-1">
            {availableSteps.map((s, idx) => (
              <button
                key={s.selector}
                type="button"
                aria-label={`Jump to guide step ${idx + 1}`}
                onClick={() => setStepIdx(idx)}
                className={`h-1 flex-1 rounded-full transition-colors ${
                  idx <= stepIdx ? 'bg-[var(--dia-accent-strong)]' : 'bg-[var(--dia-sub)]'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            {stepIdx > 0 ? (
              <Button variant="ghost" size="sm" onClick={() => setStepIdx((i) => i - 1)}>
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </Button>
            ) : (
              <span className="text-[10px] font-mono text-[var(--dia-muted)]">
                Tip: Use ← / → keys
              </span>
            )}

            {stepIdx < availableSteps.length - 1 ? (
              <Button variant="primary" size="sm" onClick={() => setStepIdx((i) => i + 1)}>
                <span>Next</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            ) : (
              <Button variant="primary" size="sm" onClick={() => void closeTour(true)}>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Got it</span>
              </Button>
            )}
          </div>
        </MotionCard>
      </div>
    </div>
  )
}
