'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { Button } from '@/components/Button'
import { Navbar } from '@/components/Navbar'
import { MotionCard } from '@/components/MotionCard'
import { useRouter } from 'next/navigation'
import { Code2, Headphones, Lightbulb, Pause, Play, Search, Sparkles, Square, Zap } from 'lucide-react'

const DEMO_BARS = [1, 8, 6, 2, 5, 4, 8, 7]

const THINKER_STAGES = {
  brute: {
    label: '1. Brute Force',
    complexity: 'O(n²)',
    ops: 28,
    badge: 'bg-rose-500/15 text-rose-400 border border-rose-500/40',
    title: 'Try Every Pair (i, j) — Start Honest, Spot the Waste',
    bottleneck:
      'Bottleneck: For left wall h=1, scanning every right wall j repeats 7 doomed checks because min(1, h[j]) can never exceed 1!',
    mentalLeap:
      'Optimal Thinker Clue: Water height is capped by the SHORTER wall. Keeping the shorter wall while shrinking width can never win!',
    voiceText:
      'Imagine holding two walls of a water tank. Brute force checks all twenty eight pairs, which wastes tons of time on short walls. Notice the shorter wall caps the water, so let us stop re-testing it!',
    frames: [
      { l: 0, r: 1, area: 1, caption: 'Pair (0, 1): min(1, 8) × 1 = 1' },
      { l: 0, r: 2, area: 2, caption: 'Pair (0, 2): min(1, 6) × 2 = 2 (still capped by h=1!)' },
      { l: 0, r: 3, area: 3, caption: 'Pair (0, 3): min(1, 2) × 3 = 3 — 28 slow checks total' },
    ],
  },
  better: {
    label: '2. Better (Sort)',
    complexity: 'O(n log n)',
    ops: 13,
    badge: 'bg-amber-500/15 text-amber-400 border border-amber-500/40',
    title: 'Sort Heights Tallest-First + Track Max Span',
    bottleneck:
      'Bottleneck: Sorting cuts O(n²) down to O(n log n), but allocates O(n) extra index pairs and still sorts bars we could skip.',
    mentalLeap:
      'Optimal Thinker Clue: What if we start at MAXIMUM width (L=0, R=7) and only move the shorter pointer inward each step?',
    voiceText:
      'Nice upgrade! Sorting tallest bars first drops twenty eight checks down to thirteen. Even better: what if we skip sorting completely by starting at maximum width on both ends?',
    frames: [
      { l: 1, r: 6, area: 40, caption: 'Tallest pair (h=8 at 1, h=8 at 6) → 8 × 5 = 40' },
      { l: 1, r: 7, area: 49, caption: 'Include h=7 at index 7 → min(8, 7) × 6 = 49!' },
      { l: 1, r: 7, area: 49, caption: 'Converges in O(n log n) time, O(n) space' },
    ],
  },
  optimal: {
    label: '3. Optimal Thinker ★',
    complexity: 'O(n)',
    ops: 6,
    badge: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/40',
    title: 'Two Pointers — Prune an Entire Row of Pairs Every Step!',
    bottleneck:
      'Zero Waste: O(n) single pass, O(1) memory — every pointer move eliminates all provably weaker containers at once!',
    mentalLeap:
      'Pattern Mastered: Whenever score = width × min(A[L], A[R]), start widest and discard whichever boundary is limiting you.',
    voiceText:
      'Here is the aha moment! Put pointers at both ends for max width, and always step the shorter wall inward. In just six fun steps, we lock in the max water area of forty nine!',
    frames: [
      { l: 0, r: 7, area: 7, caption: 'Start widest (L=0, R=7) → area = 7. Left is shorter → L++!' },
      { l: 1, r: 7, area: 49, caption: 'Now L=1 (h=8), R=7 (h=7) → min(8,7) × 6 = 49! Peak found!' },
      { l: 1, r: 6, area: 48, caption: 'R was shorter → R--! 6 steps total vs 28 in Brute Force!' },
    ],
  },
} as const

type StageKey = keyof typeof THINKER_STAGES

export default function Home() {
  const { user, demoSignIn, loading, submitting, error: authError } = useAuth()
  const router = useRouter()

  const [stage, setStage] = useState<StageKey>('optimal')
  const [stepIdx, setStepIdx] = useState(1)
  const [playing, setPlaying] = useState(false)
  const [speaking, setSpeaking] = useState(false)

  useEffect(() => {
    if (!playing) return
    const id = setInterval(() => {
      setStepIdx((prev) => (prev + 1) % 3)
    }, 1350)
    return () => clearInterval(id)
  }, [playing])

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
    }
  }, [])

  const handleInstantDemo = async () => {
    const { error } = await demoSignIn()
    if (!error) {
      router.push('/dashboard')
    }
  }

  const toggleEasyVoice = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    if (speaking) {
      window.speechSynthesis.cancel()
      setSpeaking(false)
      return
    }
    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(THINKER_STAGES[stage].voiceText)
    utter.rate = 1.05
    utter.onend = () => setSpeaking(false)
    utter.onerror = () => setSpeaking(false)
    setSpeaking(true)
    setPlaying(true)
    window.speechSynthesis.speak(utter)
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[var(--dia-accent)]" />
      </div>
    )
  }

  const activeStage = THINKER_STAGES[stage]
  const activeFrame = activeStage.frames[stepIdx]
  const waterLevel = Math.min(DEMO_BARS[activeFrame.l], DEMO_BARS[activeFrame.r])

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />

        <main className="max-w-7xl mx-auto w-full px-6 py-10 md:py-14 space-y-10 flex-1">
          {/* Split Hero: Left = Identity & Auth CTA | Right = Interactive 3-Stage Optimal Thinker Playground */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5 space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[var(--dia-border)] bg-[var(--dia-sub)] text-xs font-mono font-semibold text-[var(--dia-accent)]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>DIA ARENA · INTERACTIVE DSA COACH</span>
              </div>

              <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight leading-tight text-[var(--dia-fg)]">
                DIA — Think From{' '}
                <span className="text-[var(--dia-accent)]">Brute Force to Optimal.</span>
              </h1>

              <p className="text-sm md:text-base leading-relaxed text-[var(--dia-muted)]">
                Move your cursor across the live DP matrix, step through{' '}
                <strong>Brute Force → Better → Optimal</strong> mental leaps, play interactive Graph &amp; Array simulations with easy on-the-go voice coaching, and sync verified solves across{' '}
                <strong>LeetCode, Codeforces, CodeChef, and GFG</strong>.
              </p>

              {authError && (
                <div className="p-3 bg-red-500/15 text-red-400 rounded-lg border border-red-500/30 text-xs">
                  {authError}
                </div>
              )}

              <div className="flex flex-wrap gap-3 pt-1">
                <Button variant="primary" size="lg" href="/login">
                  Sign in
                </Button>
                <Button variant="outline" size="lg" href="/register">
                  Create account
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  onClick={handleInstantDemo}
                  disabled={submitting}
                >
                  <Zap className="w-4 h-4 text-[var(--dia-accent)]" />
                  <span>{submitting ? 'Launching Arena...' : 'Try Instant Demo Account'}</span>
                </Button>
                <Button variant="ghost" size="lg" href="/playground">
                  <Code2 className="w-4 h-4" />
                  <span>Open Code Editor</span>
                </Button>
              </div>
            </div>

            {/* Interactive Live 3-Stage Optimal Thinker Arena */}
            <MotionCard className="lg:col-span-7 p-5 md:p-6">
              <div className="space-y-4">
                {/* 3-Stage Switcher */}
                <div className="grid grid-cols-3 gap-2">
                  {(['brute', 'better', 'optimal'] as StageKey[]).map((key) => {
                    const item = THINKER_STAGES[key]
                    const isSelected = stage === key
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setStage(key)
                          setStepIdx(0)
                        }}
                        className={`text-left p-2.5 rounded-lg border transition-all ${
                          isSelected
                            ? 'border-[var(--dia-accent)] bg-[var(--dia-sub)] shadow-sm ring-1 ring-[var(--dia-accent)]/40'
                            : 'border-[var(--dia-border-subtle)] bg-[var(--dia-sub)] opacity-80 hover:opacity-100'
                        }`}
                      >
                        <div className="text-xs font-bold text-[var(--dia-fg)]">{item.label}</div>
                        <div className="text-[11px] font-mono text-[var(--dia-accent)]">
                          {item.complexity} · {item.ops} ops
                        </div>
                      </button>
                    )
                  })}
                </div>

                {/* Stage Coaching Insights */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 rounded-lg bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] leading-relaxed">
                    <span className="inline-flex items-center gap-1 font-bold text-rose-400 mr-1">
                      <Search className="w-3.5 h-3.5" />
                      <span>Spot the Bottleneck:</span>
                    </span>
                    <span className="text-[var(--dia-muted)]">{activeStage.bottleneck}</span>
                  </div>
                  <div className="p-3 rounded-lg bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] leading-relaxed">
                    <span className="inline-flex items-center gap-1 font-bold text-[var(--dia-secondary)] mr-1">
                      <Lightbulb className="w-3.5 h-3.5" />
                      <span>Optimal Thinker Leap:</span>
                    </span>
                    <span className="text-[var(--dia-muted)]">{activeStage.mentalLeap}</span>
                  </div>
                </div>

                {/* Fun Interactive Container Bars */}
                <div className="rounded-xl p-4 bg-[var(--dia-bg)] text-[var(--dia-fg)] border border-[var(--dia-border)] space-y-3">
                  <div className="flex flex-wrap justify-between items-center gap-2 text-xs font-mono">
                    <span className="text-[var(--dia-accent)] font-semibold">{activeFrame.caption}</span>
                    <span className="px-2 py-0.5 rounded bg-[var(--dia-sub)] border border-[var(--dia-secondary)]/40 text-[var(--dia-secondary)] font-bold">
                      Water Area = {activeFrame.area}
                    </span>
                  </div>

                  <div className="relative h-36 flex items-end justify-between gap-2 pt-4 px-2">
                    {DEMO_BARS.map((h, i) => {
                      const isPtr = i === activeFrame.l || i === activeFrame.r
                      const inside = i >= activeFrame.l && i <= activeFrame.r
                      return (
                        <div
                          key={i}
                          onClick={() => setStepIdx(i % 3)}
                          className="relative flex-1 h-full flex flex-col justify-end items-center cursor-pointer group"
                        >
                          {inside && (
                            <div
                              className="absolute bottom-5 inset-x-0 bg-[var(--dia-accent)]/20 border-t-2 border-dashed border-[var(--dia-accent)] transition-all duration-300"
                              style={{ height: `${Math.round((waterLevel / 8) * 80)}%` }}
                            />
                          )}
                          <span className="text-[10px] font-mono mb-1 z-10 text-[var(--dia-muted)]">{h}</span>
                          <div
                            className={`w-full max-w-[24px] rounded-t transition-all duration-300 z-10 ${
                              isPtr
                                ? 'bg-[var(--dia-accent-strong)] shadow-md scale-105'
                                : 'bg-[var(--dia-muted)]/40 group-hover:bg-[var(--dia-muted)]/70'
                            }`}
                            style={{ height: `${Math.round((h / 8) * 80)}%` }}
                          />
                          <span className="text-[10px] font-mono mt-1 z-10 text-[var(--dia-accent)] font-bold">
                            {i === activeFrame.l ? 'L↑' : i === activeFrame.r ? 'R↑' : i}
                          </span>
                        </div>
                      )
                    })}
                  </div>

                  {/* Interactive Controls + Easy On-the-Go Voice Button */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="primary"
                        onClick={() => setPlaying((p) => !p)}
                      >
                        {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{playing ? 'Pause Sim' : 'Play Sim'}</span>
                      </Button>
                      {[0, 1, 2].map((idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setStepIdx(idx)}
                          className={`px-2.5 py-1 rounded text-xs font-mono ${
                            stepIdx === idx
                              ? 'bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)] font-bold'
                              : 'bg-[var(--dia-sub)] text-[var(--dia-muted)] border border-[var(--dia-border-subtle)] hover:text-[var(--dia-fg)]'
                          }`}
                        >
                          S{idx + 1}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={toggleEasyVoice}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--dia-sub)] border border-[var(--dia-secondary)]/45 text-[var(--dia-secondary)] text-xs font-semibold hover:border-[var(--dia-secondary)] transition-colors"
                    >
                      {speaking ? <Square className="w-3.5 h-3.5" /> : <Headphones className="w-3.5 h-3.5" />}
                      <span>{speaking ? 'Stop Voice Coach' : 'Listen Easy On-the-Go'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </MotionCard>
          </div>

          {/* 3 Hover-Glowing Feature Node Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <MotionCard className="p-6">
              <div className="text-xs font-mono font-bold text-[var(--dia-accent)] mb-1">
                01 // BRUTE → BETTER → OPTIMAL
              </div>
              <h3 className="text-base font-bold mb-1.5">Train Like an Optimal Thinker</h3>
              <p className="text-xs leading-relaxed text-[var(--dia-muted)]">
                Every problem breaks down the naive idea first, exposes its exact bottleneck, and teaches the invariant clue that unlocks Python, C++, and Rust optimal solutions.
              </p>
            </MotionCard>

            <MotionCard className="p-6">
              <div className="text-xs font-mono font-bold text-[var(--dia-accent)] mb-1">
                02 // FUN INTERACTIVE SIM + POCKET TTS
              </div>
              <h3 className="text-base font-bold mb-1.5">Play the State Machine &amp; Listen Easy</h3>
              <p className="text-xs leading-relaxed text-[var(--dia-muted)]">
                Step through interactive Graphs, Trees, Sliding Windows, and 2D DP Grids while a friendly 2-speaker voice walkthrough explains every move in plain English.
              </p>
            </MotionCard>

            <MotionCard className="p-6">
              <div className="text-xs font-mono font-bold text-[var(--dia-accent)] mb-1">
                03 // 4-JUDGE LIVE SYNC &amp; PORTFOLIO
              </div>
              <h3 className="text-base font-bold mb-1.5">Verified Proof for Recruiters</h3>
              <p className="text-xs leading-relaxed text-[var(--dia-muted)]">
                Import questions from LeetCode, Codeforces, CodeChef &amp; GFG, verify official Accepted (AC) submissions, and share a login-free engineering portfolio.
              </p>
            </MotionCard>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen">
      <Navbar />

      <div className="max-w-7xl mx-auto px-6 py-10">
        <h1 className="text-3xl font-extrabold mb-2">
          DIA Arena — Welcome back, {user.full_name || user.email}
        </h1>
        <p className="text-sm text-[var(--dia-muted)] mb-8">
          Move across your study arena: import a live judge problem, step from Brute Force to Optimal, or clear your spaced-repetition queue.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <MotionCard className="p-6">
            <div className="text-xs font-mono font-bold text-[var(--dia-accent)] mb-1">
              JUDGE CONNECTOR
            </div>
            <h3 className="text-lg font-bold mb-2">Import a Problem</h3>
            <p className="text-sm text-[var(--dia-muted)] mb-4">
              Fetch directly from LeetCode, Codeforces, CodeChef, or GFG — or explore live platform catalogs.
            </p>
            <Button variant="primary" href="/problems/new">
              Import Problem
            </Button>
          </MotionCard>

          <MotionCard className="p-6">
            <div className="text-xs font-mono font-bold text-[var(--dia-accent)] mb-1">
              OPTIMAL THINKER LAB
            </div>
            <h3 className="text-lg font-bold mb-2">Explore &amp; Simulate</h3>
            <p className="text-sm text-[var(--dia-muted)] mb-4">
              Compare Brute Force → Optimized → Optimal approaches with interactive Graph/DP visualizers and easy TTS.
            </p>
            <Button variant="primary" href="/problems">
              View Problems
            </Button>
          </MotionCard>

          <MotionCard className="p-6">
            <div className="text-xs font-mono font-bold text-[var(--dia-accent)] mb-1">
              MEMORY RETENTION
            </div>
            <h3 className="text-lg font-bold mb-2">Spaced Revisions</h3>
            <p className="text-sm text-[var(--dia-muted)] mb-4">
              Lock in long-term pattern recall with confidence-based review scheduling and verified solve stats.
            </p>
            <div className="flex gap-2">
              <Button variant="primary" href="/revisions">
                Revisions
              </Button>
              <Button variant="outline" href="/analytics">
                Analytics
              </Button>
            </div>
          </MotionCard>
        </div>
      </div>
    </div>
  )
}
