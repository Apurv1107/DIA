'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { Button } from '@/components/Button'
import { MotionCard } from '@/components/MotionCard'
import { get, post } from '@/lib/api'
import { AuthGate } from '@/components/AuthGate'
import Link from 'next/link'
import { CheckCircle2, RotateCcw } from 'lucide-react'

interface RevisionItem {
  id: string
  problem_id: string
  problem_title: string
  platform: string | null
  difficulty: string | null
  status: string
  confidence_rating: number | null
  hint_count: number
  user_notes: string | null
  last_attempted_at: string | null
  next_revision_at: string | null
  is_due: boolean
}

export default function RevisionsPage() {
  return (
    <AuthGate
      title="Sign in to open your Spaced-Repetition Queue"
      description="Review scheduled DSA problems powered by adaptive SM-2 retention intervals."
    >
      <RevisionsContent />
    </AuthGate>
  )
}

function RevisionsContent() {
  const [items, setItems] = useState<RevisionItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [updatingId, setUpdatingId] = useState<string | null>(null)

  async function loadRevisions() {
    setLoading(true)
    setError('')
    try {
      const data = await get<RevisionItem[]>('/api/v1/revisions?include_upcoming=true')
      setItems(data || [])
    } catch (err: any) {
      setError(err.message || 'Failed to load revision queue')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadRevisions()
  }, [])

  async function handleQuickComplete(item: RevisionItem) {
    setUpdatingId(item.id)
    try {
      const nextConf = Math.min(5, (item.confidence_rating || 3) + 1)
      await post('/api/v1/learning-records', {
        problem_id: item.problem_id,
        status: 'solved_independently',
        independent_attempt: true,
        hint_count: item.hint_count,
        confidence_rating: nextConf,
        user_notes: item.user_notes,
      })
      await loadRevisions()
    } catch (err: any) {
      setError(err.message || 'Failed to update revision status')
    } finally {
      setUpdatingId(null)
    }
  }

  const dueItems = items.filter((i) => i.is_due)
  const upcomingItems = items.filter((i) => !i.is_due)

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mb-8">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase text-[var(--dia-accent)] mb-1">
              <RotateCcw className="w-3.5 h-3.5" />
              <span>SM-2 Memory Retention</span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-[var(--dia-fg)]">
              Spaced-Repetition Queue
            </h1>
            <p className="text-sm text-[var(--dia-muted)] mt-1">
              Problems scheduled for review based on your solve independence and confidence ratings.
            </p>
          </div>
          <Button variant="primary" href="/problems">
            Explore Problems
          </Button>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-sm">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-20">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[var(--dia-accent)]" />
          </div>
        ) : items.length === 0 ? (
          <MotionCard className="rounded-2xl p-12 text-center max-w-xl mx-auto">
            <h3 className="text-lg font-bold text-[var(--dia-fg)] mb-2">
              No revisions scheduled yet
            </h3>
            <p className="text-[var(--dia-muted)] text-sm mb-6 leading-relaxed">
              Open any imported problem and log your learning status &amp; confidence rating to automatically schedule spaced-repetition reviews.
            </p>
            <Button variant="primary" href="/problems">
              Go to Problem Explorer
            </Button>
          </MotionCard>
        ) : (
          <div className="space-y-8">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <h2 className="text-xl font-bold text-[var(--dia-fg)]">Due for Review</h2>
                <span className="px-2.5 py-0.5 rounded-md text-xs font-mono font-bold bg-amber-500/15 text-amber-400 border border-amber-500/35">
                  {dueItems.length}
                </span>
              </div>
              {dueItems.length === 0 ? (
                <MotionCard className="p-6 rounded-2xl text-sm text-[var(--dia-muted)]">
                  All caught up! Nothing is overdue right now.
                </MotionCard>
              ) : (
                <div className="space-y-3">
                  {dueItems.map((item) => (
                    <MotionCard
                      key={item.id}
                      className="p-5 rounded-2xl flex flex-col md:flex-row justify-between md:items-center gap-4"
                    >
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <Link
                            href={`/problems/${item.problem_id}`}
                            className="text-base font-bold text-[var(--dia-accent)] hover:underline"
                          >
                            {item.problem_title}
                          </Link>
                          {item.platform && (
                            <span className="px-2 py-0.5 rounded bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] text-[var(--dia-muted)] text-xs font-mono uppercase">
                              {item.platform}
                            </span>
                          )}
                          {item.difficulty && (
                            <span
                              className={`px-2 py-0.5 rounded border text-xs font-mono font-semibold capitalize ${
                                item.difficulty === 'easy'
                                  ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35'
                                  : item.difficulty === 'medium'
                                    ? 'bg-amber-500/15 text-amber-400 border-amber-500/35'
                                    : 'bg-rose-500/15 text-rose-400 border-rose-500/35'
                              }`}
                            >
                              {item.difficulty}
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-mono text-[var(--dia-muted)] mt-1.5 space-x-3">
                          <span className="capitalize">Status: {item.status.replace(/_/g, ' ')}</span>
                          <span>Confidence: {item.confidence_rating ?? '—'}/5</span>
                          <span>Hints used: {item.hint_count}</span>
                        </div>
                        {item.user_notes && (
                          <p className="text-xs text-[var(--dia-fg)]/85 mt-2 bg-[var(--dia-sub)] p-2.5 rounded-lg border border-[var(--dia-border-subtle)]">
                            {item.user_notes}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Button variant="outline" size="sm" href={`/problems/${item.problem_id}`}>
                          Practice Again
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={updatingId === item.id}
                          onClick={() => handleQuickComplete(item)}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{updatingId === item.id ? 'Updating...' : 'Mark Mastered'}</span>
                        </Button>
                      </div>
                    </MotionCard>
                  ))}
                </div>
              )}
            </div>

            {upcomingItems.length > 0 && (
              <div>
                <h2 className="text-xl font-bold text-[var(--dia-fg)] mb-4">
                  Upcoming Scheduled Reviews
                </h2>
                <MotionCard className="rounded-2xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[var(--dia-border-subtle)] bg-[var(--dia-sub)]">
                          <th className="px-4 py-3 text-xs font-mono text-[var(--dia-muted)] uppercase">
                            Problem
                          </th>
                          <th className="px-4 py-3 text-xs font-mono text-[var(--dia-muted)] uppercase">
                            Status
                          </th>
                          <th className="px-4 py-3 text-xs font-mono text-[var(--dia-muted)] uppercase">
                            Confidence
                          </th>
                          <th className="px-4 py-3 text-xs font-mono text-[var(--dia-muted)] uppercase">
                            Next Review
                          </th>
                          <th className="px-4 py-3 text-xs font-mono text-[var(--dia-muted)] uppercase">
                            Action
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {upcomingItems.map((item) => (
                          <tr
                            key={item.id}
                            className="border-b border-[var(--dia-border-subtle)] hover:bg-[var(--dia-sub)]/60"
                          >
                            <td className="px-4 py-3">
                              <Link
                                href={`/problems/${item.problem_id}`}
                                className="font-semibold text-sm text-[var(--dia-accent)] hover:underline"
                              >
                                {item.problem_title}
                              </Link>
                            </td>
                            <td className="px-4 py-3 text-xs font-mono text-[var(--dia-muted)] capitalize">
                              {item.status.replace(/_/g, ' ')}
                            </td>
                            <td className="px-4 py-3 text-xs font-mono text-[var(--dia-fg)]">
                              {item.confidence_rating ? `${item.confidence_rating}/5` : '—'}
                            </td>
                            <td className="px-4 py-3 text-xs font-mono text-[var(--dia-muted)]">
                              {item.next_revision_at
                                ? new Date(item.next_revision_at).toLocaleDateString()
                                : '—'}
                            </td>
                            <td className="px-4 py-3">
                              <Button variant="outline" size="sm" href={`/problems/${item.problem_id}`}>
                                Open
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </MotionCard>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
