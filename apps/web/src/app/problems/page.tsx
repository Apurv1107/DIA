'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { Button } from '@/components/Button'
import { MotionCard } from '@/components/MotionCard'
import { get } from '@/lib/api'
import { Problem } from '@/types'

export default function ProblemsPage() {
  const [problems, setProblems] = useState<Problem[]>([])
  const [loading, setLoading] = useState(true)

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

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mb-8">
          <div>
            <div className="text-xs font-mono font-bold text-[var(--dia-accent)] uppercase">
              Interactive Study Nodes
            </div>
            <h1 className="text-3xl font-extrabold">Problem Explorer</h1>
          </div>
          <Button variant="primary" href="/problems/new">
            Import Problem
          </Button>
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-500"></div>
          </div>
        ) : problems.length === 0 ? (
          <MotionCard className="p-12 text-center max-w-lg mx-auto">
            <h3 className="text-[var(--dia-muted)] text-lg font-semibold mb-4">No problems yet</h3>
            <Button variant="primary" href="/problems/new">
              Import your first problem
            </Button>
          </MotionCard>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {problems.map((p) => (
              <MotionCard key={p.id} className="p-5 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] text-[var(--dia-muted)]">
                      {p.platform || 'custom'}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold capitalize ${
                        p.difficulty === 'easy'
                          ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                          : p.difficulty === 'medium'
                            ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                            : p.difficulty === 'hard'
                              ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                              : 'bg-[var(--dia-sub)] text-[var(--dia-muted)]'
                      }`}
                    >
                      {p.difficulty || 'medium'}
                    </span>
                  </div>

                  <a
                    href={`/problems/${p.id}`}
                    className="block text-base font-bold text-[var(--dia-fg)] hover:text-[var(--dia-accent)] transition-colors line-clamp-2"
                  >
                    {p.title}
                  </a>

                  {p.tags && p.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {p.tags.slice(0, 4).map((t, idx) => (
                        <span
                          key={idx}
                          className="text-[10px] font-mono px-2 py-0.5 rounded bg-[var(--dia-sub)] text-[var(--dia-muted)]"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-[var(--dia-border-subtle)] flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-[var(--dia-muted)]">
                    {new Date(p.created_at).toLocaleDateString()}
                  </span>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" href={`/problems/${p.id}`}>
                      View
                    </Button>
                    <Button variant="primary" size="sm" href={`/problems/${p.id}/analyze`}>
                      Analyze
                    </Button>
                  </div>
                </div>
              </MotionCard>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
