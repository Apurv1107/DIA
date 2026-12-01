'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { Button } from '@/components/Button'
import { MotionCard } from '@/components/MotionCard'
import { get } from '@/lib/api'
import { AuthGate } from '@/components/AuthGate'
import { BarChart3, ArrowLeft } from 'lucide-react'

export default function AnalyticsPage() {
  return (
    <AuthGate
      title="Sign in to view your Mastery Analytics"
      description="Analyze your independent solve rate, pattern coverage, and spaced-repetition telemetry."
    >
      <AnalyticsContent />
    </AuthGate>
  )
}

function AnalyticsContent() {
  const [overview, setOverview] = useState<any>(null)
  const [patterns, setPatterns] = useState<any>(null)
  const [progress, setProgress] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    loadAnalytics()
  }, [])

  async function loadAnalytics() {
    setLoading(true)
    try {
      const [overviewRes, patternsRes, progressRes] = await Promise.all([
        get<any>('/api/v1/analytics'),
        get<any>('/api/v1/analytics/patterns'),
        get<any[]>('/api/v1/analytics/progress'),
      ])
      setOverview(overviewRes)
      setPatterns(patternsRes)
      setProgress(progressRes)
    } catch (err: any) {
      setError(err.message || 'Failed to load analytics')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-wrap justify-between items-center gap-4 mb-8">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase text-[var(--dia-accent)] mb-1">
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Performance Telemetry</span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-[var(--dia-fg)]">Analytics</h1>
          </div>
          <Button variant="outline" href="/dashboard">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Dashboard</span>
          </Button>
        </div>

        {loading && (
          <div className="flex justify-center py-20">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[var(--dia-accent)] mx-auto mb-4" />
              <p className="text-[var(--dia-muted)] text-sm font-mono">Loading analytics...</p>
            </div>
          </div>
        )}

        {!loading && error && (
          <MotionCard className="text-center p-8 rounded-2xl mb-8 max-w-xl mx-auto">
            <h2 className="text-[var(--dia-fg)] font-bold text-lg mb-2">
              Sign in to view your personal analytics
            </h2>
            <p className="text-[var(--dia-muted)] text-sm mb-5">{error}</p>
            <div className="flex justify-center gap-3">
              <Button variant="primary" href="/login">
                Sign In
              </Button>
              <Button variant="outline" onClick={() => window.location.reload()}>
                Retry
              </Button>
            </div>
          </MotionCard>
        )}

        {!loading && !error && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
              <MotionCard className="p-6 rounded-2xl">
                <div className="text-[var(--dia-muted)] text-xs font-mono uppercase font-semibold mb-1">
                  Total Problems
                </div>
                <div className="text-3xl font-extrabold font-mono text-[var(--dia-accent)] tabular-nums">
                  {overview?.total_problems ?? 0}
                </div>
              </MotionCard>
              <MotionCard className="p-6 rounded-2xl">
                <div className="text-[var(--dia-muted)] text-xs font-mono uppercase font-semibold mb-1">
                  AI Analyses
                </div>
                <div className="text-3xl font-extrabold font-mono text-[var(--dia-fg)] tabular-nums">
                  {overview?.total_analyses ?? 0}
                </div>
              </MotionCard>
              <MotionCard className="p-6 rounded-2xl">
                <div className="text-[var(--dia-muted)] text-xs font-mono uppercase font-semibold mb-1">
                  Total Solutions
                </div>
                <div className="text-3xl font-extrabold font-mono text-[var(--dia-secondary)] tabular-nums">
                  {overview?.total_solutions ?? 0}
                </div>
              </MotionCard>
              <MotionCard className="p-6 rounded-2xl">
                <div className="text-[var(--dia-muted)] text-xs font-mono uppercase font-semibold mb-1">
                  Success Rate
                </div>
                <div className="text-3xl font-extrabold font-mono text-[var(--dia-fg)] tabular-nums">
                  {overview?.success_rate ?? 0}%
                </div>
              </MotionCard>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
              {[
                { title: 'Difficulty Distribution', data: overview?.difficulty_distribution },
                { title: 'Platform Distribution', data: overview?.platform_distribution },
                { title: 'Approach Distribution', data: overview?.approach_distribution },
              ].map((section) => (
                <MotionCard key={section.title} className="p-6 rounded-2xl">
                  <h2 className="text-base font-bold text-[var(--dia-fg)] mb-4">
                    {section.title}
                  </h2>
                  <div className="space-y-2.5">
                    {Object.entries(section.data || {}).map(([k, count]) => (
                      <div
                        key={k}
                        className="flex justify-between items-center px-3 py-2 bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] rounded-xl"
                      >
                        <span className="text-xs font-mono text-[var(--dia-muted)] capitalize">
                          {k.replace(/_/g, ' ')}
                        </span>
                        <span className="text-sm font-mono font-bold text-[var(--dia-fg)] tabular-nums">
                          {String(count)}
                        </span>
                      </div>
                    ))}
                    {Object.keys(section.data || {}).length === 0 && (
                      <p className="text-[var(--dia-muted)] text-sm text-center py-4">No data</p>
                    )}
                  </div>
                </MotionCard>
              ))}
            </div>

            <MotionCard className="p-6 rounded-2xl mb-8">
              <h2 className="text-base font-bold text-[var(--dia-fg)] mb-4">
                Pattern Proficiency
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--dia-border-subtle)] bg-[var(--dia-sub)]">
                      <th className="px-4 py-3 text-xs font-mono uppercase text-[var(--dia-muted)]">
                        Pattern
                      </th>
                      <th className="px-4 py-3 text-xs font-mono uppercase text-[var(--dia-muted)]">
                        Category
                      </th>
                      <th className="px-4 py-3 text-xs font-mono uppercase text-[var(--dia-muted)]">
                        Problems
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {(patterns?.patterns || []).map((p: any, i: number) => (
                      <tr key={i} className="border-b border-[var(--dia-border-subtle)]">
                        <td className="px-4 py-3 text-sm font-semibold text-[var(--dia-fg)]">
                          {p.name}
                        </td>
                        <td className="px-4 py-3 text-xs font-mono text-[var(--dia-muted)] capitalize">
                          {p.category}
                        </td>
                        <td className="px-4 py-3 text-sm font-mono font-bold text-[var(--dia-accent)]">
                          {p.problem_count}
                        </td>
                      </tr>
                    ))}
                    {(patterns?.patterns || []).length === 0 && (
                      <tr>
                        <td colSpan={3} className="px-4 py-6 text-center text-[var(--dia-muted)] text-sm">
                          No pattern data yet
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </MotionCard>

            <MotionCard className="p-6 rounded-2xl">
              <h2 className="text-base font-bold text-[var(--dia-fg)] mb-4">
                Learning Progress (Last 30 Days)
              </h2>
              <div className="h-64 w-full flex items-end gap-2 px-4 py-3 bg-[var(--dia-sub)] rounded-xl border border-[var(--dia-border-subtle)]">
                {progress.map((day, i) => {
                  const maxCount = Math.max(...progress.map((d) => d.count))
                  const height = maxCount > 0 ? (day.count / maxCount) * 100 : 0
                  return (
                    <div key={i} className="flex-1 flex flex-col items-center justify-end gap-1 h-full">
                      <div
                        className="w-full bg-[var(--dia-accent-strong)] rounded-t transition-all"
                        style={{ height: `${height}%` }}
                        title={`${day.date}: ${day.count}`}
                      />
                      <span className="text-[11px] font-mono text-[var(--dia-muted)]">{day.date}</span>
                    </div>
                  )
                })}
                {progress.length === 0 && (
                  <div className="flex items-center justify-center w-full h-full text-[var(--dia-muted)] text-sm">
                    No progress data yet
                  </div>
                )}
              </div>
            </MotionCard>
          </>
        )}
      </div>
    </div>
  )
}
