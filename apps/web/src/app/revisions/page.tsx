'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { Button } from '@/components/Button'
import { get, post } from '@/lib/api'
import Link from 'next/link'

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
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="max-w-6xl mx-auto px-6 py-8">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Spaced-Repetition Queue</h1>
            <p className="text-sm text-gray-600 mt-1">
              Problems scheduled for review based on your solve independence and confidence ratings.
            </p>
          </div>
          <Button variant="primary" href="/problems">
            Explore Problems
          </Button>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-20">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          </div>
        ) : items.length === 0 ? (
          <div className="bg-white rounded-lg border border-gray-200 p-12 text-center shadow-sm">
            <h3 className="text-lg font-semibold text-gray-800 mb-2">No revisions scheduled yet</h3>
            <p className="text-gray-600 text-sm mb-6 max-w-md mx-auto">
              Open any imported problem and log your learning status &amp; confidence rating to automatically schedule spaced-repetition reviews.
            </p>
            <Button variant="primary" href="/problems">
              Go to Problem Explorer
            </Button>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Due Now */}
            <div>
              <div className="flex items-center gap-2 mb-4">
                <h2 className="text-xl font-bold text-gray-900">Due for Review</h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                  {dueItems.length}
                </span>
              </div>
              {dueItems.length === 0 ? (
                <div className="bg-white p-6 rounded-lg border border-gray-200 text-sm text-gray-600">
                  All caught up! Nothing is overdue right now.
                </div>
              ) : (
                <div className="space-y-3">
                  {dueItems.map((item) => (
                    <div
                      key={item.id}
                      className="bg-white p-5 rounded-lg border border-amber-200 shadow-sm flex flex-col md:flex-row justify-between md:items-center gap-4"
                    >
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <Link
                            href={`/problems/${item.problem_id}`}
                            className="text-lg font-semibold text-blue-700 hover:underline"
                          >
                            {item.problem_title}
                          </Link>
                          {item.platform && (
                            <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-600 text-xs capitalize">
                              {item.platform}
                            </span>
                          )}
                          {item.difficulty && (
                            <span
                              className={`px-2 py-0.5 rounded text-xs font-medium capitalize ${
                                item.difficulty === 'easy'
                                  ? 'bg-green-100 text-green-700'
                                  : item.difficulty === 'medium'
                                  ? 'bg-yellow-100 text-yellow-700'
                                  : 'bg-red-100 text-red-700'
                              }`}
                            >
                              {item.difficulty}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-gray-500 mt-1 space-x-3">
                          <span className="capitalize">Status: {item.status.replace(/_/g, ' ')}</span>
                          <span>Confidence: {item.confidence_rating ?? '—'}/5</span>
                          <span>Hints used: {item.hint_count}</span>
                        </div>
                        {item.user_notes && (
                          <p className="text-sm text-gray-600 mt-2 bg-gray-50 p-2 rounded border border-gray-100">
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
                          {updatingId === item.id ? 'Updating...' : 'Mark Mastered'}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Upcoming */}
            {upcomingItems.length > 0 && (
              <div>
                <h2 className="text-xl font-bold text-gray-900 mb-4">Upcoming Scheduled Reviews</h2>
                <div className="bg-white rounded-lg border border-gray-200 overflow-hidden shadow-sm">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-gray-200 bg-gray-50">
                        <th className="px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Problem</th>
                        <th className="px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Status</th>
                        <th className="px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Confidence</th>
                        <th className="px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Next Review</th>
                        <th className="px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {upcomingItems.map((item) => (
                        <tr key={item.id} className="border-b border-gray-100 hover:bg-gray-50">
                          <td className="px-4 py-3">
                            <Link
                              href={`/problems/${item.problem_id}`}
                              className="font-medium text-blue-600 hover:underline"
                            >
                              {item.problem_title}
                            </Link>
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-600 capitalize">
                            {item.status.replace(/_/g, ' ')}
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-600">
                            {item.confidence_rating ? `${item.confidence_rating}/5` : '—'}
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-600">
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
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
