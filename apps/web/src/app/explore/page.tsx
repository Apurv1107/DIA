'use client'

import { useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { MotionCard } from '@/components/MotionCard'
import { Button } from '@/components/Button'
import { BlurredSolutionExplorer } from '@/components/BlurredSolutionExplorer'
import { CodeEditorWorkspace } from '@/components/CodeEditorWorkspace'
import { useAuth } from '@/hooks/useAuth'
import { EditorLanguage } from '@/lib/codeRunner'
import { PUBLIC_DSA_GUIDES, PublicProblemGuide } from '@/data/publicCatalog'
import { Solution } from '@/types'
import { BookOpen, Code2, Compass, Lightbulb, Lock, PlusCircle, Sparkles, Zap } from 'lucide-react'

function buildBlurredProps(guide: PublicProblemGuide): {
  solutions: Solution[]
  approachesMeta: Array<Record<string, any>>
} {
  const solutions: Solution[] = []
  const approachesMeta: Array<Record<string, any>> = []
  const nowIso = '2026-12-01T00:00:00Z'

  for (const st of guide.stages) {
    const approachType = st.approach_type === 'better' ? 'optimized' : st.approach_type
    approachesMeta.push({
      approach_type: approachType,
      description: st.description,
      algorithm_steps: st.algorithm_steps,
      trade_offs: st.trade_offs,
    })

    const langPairs: Array<[string, string | undefined]> = [
      ['python', st.python_code],
      ['cpp', st.cpp_code],
      ['rust', st.rust_code],
    ]
    for (const [lang, code] of langPairs) {
      if (!code) continue
      solutions.push({
        id: `${guide.id}-${approachType}-${lang}`,
        problem_id: guide.id,
        user_id: 'public-guest',
        approach_type: approachType,
        language: lang,
        source_code: code,
        explanation: st.description,
        time_complexity: st.time_complexity,
        space_complexity: st.space_complexity,
        correctness_notes: st.correctness_notes,
        is_ai_generated: false,
        created_at: nowIso,
        updated_at: nowIso,
      })
    }
  }

  return { solutions, approachesMeta }
}

export default function ExplorePublicPage() {
  const { user, loading: authLoading } = useAuth()
  const isAuthed = Boolean(user)

  const [selectedId, setSelectedId] = useState(PUBLIC_DSA_GUIDES[0].id)
  const [hintsShown, setHintsShown] = useState<number>(1)
  const [editorCode, setEditorCode] = useState<string | null>(null)
  const [editorLang, setEditorLang] = useState<EditorLanguage | null>(null)
  const [lockedNotice, setLockedNotice] = useState<string | null>(null)

  const activeGuide =
    isAuthed
      ? PUBLIC_DSA_GUIDES.find((g) => g.id === selectedId) || PUBLIC_DSA_GUIDES[0]
      : PUBLIC_DSA_GUIDES[0]
  const blurred = buildBlurredProps(activeGuide)
  const maxHints = isAuthed ? activeGuide.hints.length : Math.min(2, activeGuide.hints.length)
  const effectiveHintsShown = Math.min(hintsShown, maxHints)

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="w-full max-w-[1700px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase text-[var(--dia-accent)] mb-1">
              <Compass className="w-3.5 h-3.5" />
              <span>
                {isAuthed
                  ? 'Interactive Pattern Explorer · Full Studio Access'
                  : 'Interactive Pattern Explorer · Free Preview (1 of 4 Guides)'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--dia-fg)]">
              Explore Brute Force &rarr; Optimal Guides
            </h1>
            <p className="text-sm text-[var(--dia-muted)] mt-1 max-w-2xl">
              {isAuthed
                ? 'Unlock progressive 5-rung Socratic hints, reveal Python/C++/Rust progressions, and test implementations directly on your CPU or Local OS Kernel.'
                : 'Try our curated Two Sum walkthrough with 2 Socratic hints, Brute Force solution preview, and a browser Python/JS sandbox. Sign in free for all guides, 5 hints, and Optimal code.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" href="/cheatsheets">
              <BookOpen className="w-3.5 h-3.5" />
              <span>DSA Cheat Sheets</span>
            </Button>
            {!authLoading &&
              (isAuthed ? (
                <Button variant="primary" size="sm" href="/problems/new">
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Import Custom Problem</span>
                </Button>
              ) : (
                <Button variant="primary" size="sm" href="/register">
                  <Zap className="w-3.5 h-3.5" />
                  <span>Create Free Account</span>
                </Button>
              ))}
          </div>
        </div>

        {/* Pattern Guide Selector */}
        <div data-tour="explore-guides" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {PUBLIC_DSA_GUIDES.map((item, idx) => {
            const active = item.id === activeGuide.id
            const locked = !isAuthed && idx > 0
            return (
              <MotionCard
                key={item.id}
                className={`rounded-xl ${
                  active
                    ? 'ring-2 ring-[var(--dia-accent)] border-[var(--dia-accent)]'
                    : locked
                    ? 'opacity-80'
                    : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (locked) {
                      setLockedNotice(
                        `"${item.title}" (${item.pattern}) requires a free DIA account. Sign in to unlock all 4 walkthroughs, Optimal code, and SM-2 tracking.`
                      )
                      return
                    }
                    setLockedNotice(null)
                    setSelectedId(item.id)
                    setHintsShown(1)
                    setEditorCode(null)
                    setEditorLang(null)
                  }}
                  className="w-full text-left p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase">
                    <span className="text-[var(--dia-accent)] font-bold inline-flex items-center gap-1">
                      {locked && <Lock className="w-3 h-3" />}
                      <span>{item.pattern}</span>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[var(--dia-sub)] text-[var(--dia-secondary)]">
                      {locked ? 'Account' : item.difficulty}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-[var(--dia-fg)]">{item.title}</div>
                </button>
              </MotionCard>
            )
          })}
        </div>

        {lockedNotice && !isAuthed && (
          <MotionCard className="p-4 rounded-xl border-[var(--dia-accent)]/40 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-[var(--dia-fg)]">
              <Lock className="w-4 h-4 text-[var(--dia-accent)] shrink-0" />
              <span>{lockedNotice}</span>
            </div>
            <div className="flex gap-2 shrink-0">
              <Button variant="primary" size="sm" href="/register">
                Create Free Account
              </Button>
              <Button variant="outline" size="sm" href="/login">
                Sign In
              </Button>
            </div>
          </MotionCard>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left: Problem Brief, 5-Rung Hint Ladder, Blurred 3-Stage Code */}
          <div className="xl:col-span-6 space-y-6">
            <MotionCard className="p-6 rounded-2xl space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-[var(--dia-fg)]">{activeGuide.title}</h2>
                <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] text-[var(--dia-secondary)]">
                  {activeGuide.pattern}
                </span>
              </div>
              <p className="text-sm text-[var(--dia-fg)]/90 leading-relaxed">{activeGuide.summary}</p>
              <div className="flex flex-wrap gap-2 pt-1">
                {activeGuide.constraints.map((c) => (
                  <code
                    key={c}
                    className="px-2.5 py-1 rounded-md bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] font-mono text-[11px] text-[var(--dia-muted)]"
                  >
                    {c}
                  </code>
                ))}
              </div>
            </MotionCard>

            {/* 5-Rung Socratic Hint Ladder */}
            <div data-tour="explore-hints">
            <MotionCard className="p-6 rounded-2xl space-y-3">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div className="inline-flex items-center gap-2 font-bold text-sm text-[var(--dia-fg)]">
                  <Lightbulb className="w-4 h-4 text-amber-400" />
                  <span>
                    5-Rung Socratic Hint Ladder ({effectiveHintsShown}/{activeGuide.hints.length})
                  </span>
                </div>
                {effectiveHintsShown < maxHints ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setHintsShown((n) => Math.min(maxHints, n + 1))}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    <span>Unlock Rung {effectiveHintsShown + 1}</span>
                  </Button>
                ) : !isAuthed ? (
                  <Button variant="outline" size="sm" href="/login">
                    <Lock className="w-3.5 h-3.5 text-[var(--dia-accent)]" />
                    <span>Sign In for Rungs 3–5</span>
                  </Button>
                ) : null}
              </div>
              <div className="space-y-2">
                {activeGuide.hints.slice(0, effectiveHintsShown).map((hint, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] text-xs leading-relaxed"
                  >
                    <span className="font-mono font-bold text-amber-400 mr-2">
                      RUNG {idx + 1}:
                    </span>
                    <span className="text-[var(--dia-fg)]">{hint}</span>
                  </div>
                ))}
              </div>
              {!isAuthed && effectiveHintsShown >= maxHints && (
                <div className="p-3 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[var(--dia-muted)]">
                    Guest preview caps at Rung 2. Unlock Rungs 3–5 &amp; save progress with a free account.
                  </span>
                  <div className="flex gap-2">
                    <Button variant="primary" size="sm" href="/register">
                      Sign Up Free
                    </Button>
                    <Button variant="outline" size="sm" href="/login">
                      Sign In
                    </Button>
                  </div>
                </div>
              )}
            </MotionCard>
            </div>

            <BlurredSolutionExplorer
              solutions={blurred.solutions}
              approachesMeta={blurred.approachesMeta}
              lockedStages={isAuthed ? [] : ['optimized', 'optimal']}
              onLoadIntoEditor={(code, lang) => {
                setEditorLang(lang)
                setEditorCode(code)
              }}
            />
          </div>

          {/* Right: Live Sandbox IDE */}
          <div className="xl:col-span-6 space-y-4">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase text-[var(--dia-secondary)]">
                <Code2 className="w-4 h-4" />
                <span>
                  {isAuthed
                    ? 'Interactive Code Sandbox (Browser CPU / Local OS Kernel)'
                    : 'Guest Sandbox Preview (Python 3 & JavaScript)'}
                </span>
              </span>
            </div>
            <CodeEditorWorkspace
              storageKey={`explore-${activeGuide.id}`}
              externalCode={editorCode}
              externalLanguage={editorLang}
            />
          </div>
        </div>
      </main>
    </div>
  )
}
