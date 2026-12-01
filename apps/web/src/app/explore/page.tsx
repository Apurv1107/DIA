'use client'

import { useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { MotionCard } from '@/components/MotionCard'
import { Button } from '@/components/Button'
import { BlurredSolutionExplorer } from '@/components/BlurredSolutionExplorer'
import { CodeEditorWorkspace } from '@/components/CodeEditorWorkspace'
import { EditorLanguage } from '@/lib/codeRunner'
import { PUBLIC_DSA_GUIDES, PublicProblemGuide } from '@/data/publicCatalog'
import { Solution } from '@/types'
import { BookOpen, Code2, Compass, Lightbulb, Sparkles, Zap } from 'lucide-react'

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
  const [selectedId, setSelectedId] = useState(PUBLIC_DSA_GUIDES[0].id)
  const [hintsShown, setHintsShown] = useState<number>(1)
  const [editorCode, setEditorCode] = useState<string | null>(null)
  const [editorLang, setEditorLang] = useState<EditorLanguage | null>(null)

  const guide = PUBLIC_DSA_GUIDES.find((g) => g.id === selectedId) || PUBLIC_DSA_GUIDES[0]
  const blurred = buildBlurredProps(guide)

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="w-full max-w-[1700px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase text-[var(--dia-accent)] mb-1">
              <Compass className="w-3.5 h-3.5" />
              <span>Free Interactive Pattern Explorer · Zero Sign-In Required</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--dia-fg)]">
              Explore Brute Force → Optimal Guides
            </h1>
            <p className="text-sm text-[var(--dia-muted)] mt-1 max-w-2xl">
              Unlock progressive 5-rung Socratic hints, unblur Python/C++/Rust implementations only when you choose, and stress-test directly on your CPU — no account needed.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" href="/cheatsheets">
              <BookOpen className="w-3.5 h-3.5" />
              <span>DSA Cheat Sheets</span>
            </Button>
            <Button variant="primary" size="sm" href="/register">
              <Zap className="w-3.5 h-3.5" />
              <span>Create Free Account to Save History</span>
            </Button>
          </div>
        </div>

        {/* Pattern Guide Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {PUBLIC_DSA_GUIDES.map((item) => {
            const active = item.id === guide.id
            return (
              <MotionCard
                key={item.id}
                className={`rounded-xl ${
                  active ? 'ring-2 ring-[var(--dia-accent)] border-[var(--dia-accent)]' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(item.id)
                    setHintsShown(1)
                    setEditorCode(null)
                    setEditorLang(null)
                  }}
                  className="w-full text-left p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase">
                    <span className="text-[var(--dia-accent)] font-bold">{item.pattern}</span>
                    <span className="px-2 py-0.5 rounded bg-[var(--dia-sub)] text-[var(--dia-secondary)]">
                      {item.difficulty}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-[var(--dia-fg)]">{item.title}</div>
                </button>
              </MotionCard>
            )
          })}
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left: Problem Brief, 5-Rung Hint Ladder, Blurred 3-Stage Code */}
          <div className="xl:col-span-6 space-y-6">
            <MotionCard className="p-6 rounded-2xl space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-[var(--dia-fg)]">{guide.title}</h2>
                <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] text-[var(--dia-secondary)]">
                  {guide.pattern}
                </span>
              </div>
              <p className="text-sm text-[var(--dia-fg)]/90 leading-relaxed">{guide.summary}</p>
              <div className="flex flex-wrap gap-2 pt-1">
                {guide.constraints.map((c) => (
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
            <MotionCard className="p-6 rounded-2xl space-y-3">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div className="inline-flex items-center gap-2 font-bold text-sm text-[var(--dia-fg)]">
                  <Lightbulb className="w-4 h-4 text-amber-400" />
                  <span>5-Rung Socratic Hint Ladder ({hintsShown}/5)</span>
                </div>
                {hintsShown < guide.hints.length && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setHintsShown((n) => Math.min(guide.hints.length, n + 1))}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    <span>Unlock Rung {hintsShown + 1}</span>
                  </Button>
                )}
              </div>
              <div className="space-y-2">
                {guide.hints.slice(0, hintsShown).map((hint, idx) => (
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
            </MotionCard>

            <BlurredSolutionExplorer
              solutions={blurred.solutions}
              approachesMeta={blurred.approachesMeta}
              onLoadIntoEditor={(code, lang) => {
                setEditorLang(lang)
                setEditorCode(code)
              }}
            />
          </div>

          {/* Right: Live Zero-Login Sandbox IDE */}
          <div className="xl:col-span-6 space-y-4">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase text-[var(--dia-secondary)]">
                <Code2 className="w-4 h-4" />
                <span>Instant Guest Sandbox (Runs Locally on Your CPU)</span>
              </span>
            </div>
            <CodeEditorWorkspace
              storageKey={`explore-${guide.id}`}
              externalCode={editorCode}
              externalLanguage={editorLang}
            />
          </div>
        </div>
      </main>
    </div>
  )
}
