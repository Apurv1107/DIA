'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useMemo, useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { Button } from '@/components/Button'
import { MotionCard } from '@/components/MotionCard'
import { get } from '@/lib/api'
import { AuthGate } from '@/components/AuthGate'
import { Problem } from '@/types'
import { Compass, Eye, PlusCircle, Sparkles } from 'lucide-react'

function getDifficultyPillStyle(difficulty?: string | null) {
  switch ((difficulty || 'medium').toLowerCase()) {
    case 'easy':
      return 'bg-emerald-500/15 text-emerald-500 border-emerald-500/35'
    case 'hard':
      return 'bg-rose-500/15 text-rose-500 border-rose-500/35'
    default:
      return 'bg-amber-500/15 text-amber-500 border-amber-500/35'
  }
}

export default function ProblemsPage() {
  return (
    <AuthGate
      title="Sign in to view your Problem Explorer"
      description="Browse your personal DSA workspace, or visit our free no-sign-in Pattern Explorer."
    >
      <ProblemsContent />
    </AuthGate>
  )
}

function ProblemsContent() {
  const [problems, setProblems] = useState<Problem[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | 'easy' | 'medium' | 'hard'>('all')

  useEffect(() => {
    async function loadProblems() {
      try {
        const data = await get<Problem[]>('/api/v1/problems')
        setProblems(data || [])
      } catch {
        setProblems([])
      } finally {
        setLoading(false)
      }
    }

    loadProblems()
  }, [])

  const filteredProblems = useMemo(() => {
    return problems.filter((p) => {
      const matchesDiff =
        difficultyFilter === 'all' ||
        (p.difficulty || 'medium').toLowerCase() === difficultyFilter
      const q = searchQuery.trim().toLowerCase()
      if (!q) return matchesDiff
      const inTitle = p.title.toLowerCase().includes(q)
      const inPlatform = (p.platform || '').toLowerCase().includes(q)
      const inTags = Array.isArray(p.tags) && p.tags.some((t) => t.toLowerCase().includes(q))
      return matchesDiff && (inTitle || inPlatform || inTags)
    })
  }, [problems, searchQuery, difficultyFilter])

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header & Harmonized Controls */}
        <div className="flex flex-col lg:flex-row justify-between lg:items-end gap-5 mb-7">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold tracking-wider text-[var(--dia-accent)] uppercase mb-1">
              <Compass className="w-3.5 h-3.5" />
              <span>Interactive Study Nodes · {problems.length} {problems.length === 1 ? 'Problem' : 'Problems'}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--dia-fg)]">
              Problem Explorer
            </h1>
            <p className="text-sm text-[var(--dia-muted)] mt-1">
              Open any study node to simulate states interactively, walk Brute Force &rarr; Optimal, or listen on the go.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {problems.length > 0 && (
              <div data-tour="problems-search" className="flex flex-wrap items-center gap-3">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by title, tag, or judge..."
                  className="px-3.5 py-2 rounded-lg text-xs font-sans border border-[var(--dia-border)] w-56 sm:w-64 outline-none focus:border-[var(--dia-accent)]"
                />
                <div className="inline-flex rounded-lg border border-[var(--dia-border-subtle)] bg-[var(--dia-sub)] p-1">
                  {(['all', 'easy', 'medium', 'hard'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setDifficultyFilter(lvl)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize transition-colors ${
                        difficultyFilter === lvl
                          ? 'bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)]'
                          : 'text-[var(--dia-muted)] hover:text-[var(--dia-fg)]'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div data-tour="problems-import" className="inline-flex">
              <Button variant="primary" href="/problems/new">
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Import Problem</span>
              </Button>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <div className="animate-spin rounded-full h-11 w-11 border-b-2 border-[var(--dia-accent)]" />
          </div>
        ) : problems.length === 0 ? (
          <MotionCard className="p-12 text-center max-w-lg mx-auto">
            <h3 className="text-[var(--dia-muted)] text-lg font-semibold mb-4">No problems yet</h3>
            <Button variant="primary" href="/problems/new">
              Import your first problem
            </Button>
          </MotionCard>
        ) : filteredProblems.length === 0 ? (
          <MotionCard className="p-10 text-center max-w-lg mx-auto">
            <h3 className="text-base font-semibold text-[var(--dia-fg)] mb-2">
              No matching study nodes
            </h3>
            <p className="text-xs text-[var(--dia-muted)] mb-4">
              Try clearing your search query or switching difficulty filters.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchQuery('')
                setDifficultyFilter('all')
              }}
            >
              Reset Filters
            </Button>
          </MotionCard>
        ) : (
          <div data-tour="problems-grid" className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-5 items-stretch">
            {filteredProblems.map((p) => {
              const tags = Array.isArray(p.tags) ? p.tags.filter(Boolean) : []
              const visibleTags = tags.slice(0, 4)
              const extraCount = Math.max(0, tags.length - 4)

              return (
                <MotionCard
                  key={p.id}
                  className="p-5 flex flex-col justify-between min-h-[216px] rounded-2xl"
                >
                  <div className="flex flex-col gap-3">
                    {/* Harmonized Metadata Row */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-mono font-medium uppercase tracking-wide bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] text-[var(--dia-muted)]">
                        {p.platform || 'custom'}
                      </span>
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-mono font-semibold capitalize ${getDifficultyPillStyle(
                          p.difficulty
                        )}`}
                      >
                        {p.difficulty || 'medium'}
                      </span>
                    </div>

                    {/* Crisp Aligned Title */}
                    <a
                      href={`/problems/${p.id}`}
                      className="block text-[16px] font-semibold tracking-tight leading-snug text-[var(--dia-fg)] hover:text-[var(--dia-accent)] transition-colors line-clamp-2 min-h-[2.75rem]"
                    >
                      {p.title}
                    </a>

                    {/* Uniform Topic Chips Row */}
                    <div className="flex flex-wrap items-center gap-1.5 min-h-[1.75rem]">
                      {visibleTags.length > 0 ? (
                        <>
                          {visibleTags.map((t, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center text-[11px] font-mono px-2 py-0.5 rounded-md bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] text-[var(--dia-muted)]"
                            >
                              {t}
                            </span>
                          ))}
                          {extraCount > 0 && (
                            <span className="text-[11px] font-mono text-[var(--dia-muted)] px-1">
                              +{extraCount}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="inline-flex items-center text-[11px] font-mono px-2 py-0.5 rounded-md bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] text-[var(--dia-muted)] opacity-75">
                          algorithmic practice
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Balanced Card Footer */}
                  <div className="pt-3.5 mt-4 border-t border-[var(--dia-border-subtle)] flex items-center justify-between gap-2">
                    <span className="text-xs font-mono text-[var(--dia-muted)]">
                      {new Date(p.created_at).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </span>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm" href={`/problems/${p.id}`}>
                        <Eye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </Button>
                      <Button variant="primary" size="sm" href={`/problems/${p.id}/analyze`}>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Analyze</span>
                      </Button>
                    </div>
                  </div>
                </MotionCard>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
