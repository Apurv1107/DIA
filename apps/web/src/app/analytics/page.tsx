'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { Button } from '@/components/Button'
import { get } from '@/lib/api'

export default function AnalyticsPage() {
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
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Analytics</h1>
          <Button variant="outline" href="/dashboard">
            Back to Dashboard
          </Button>
        </div>

        {loading && (
          <div className="flex justify-center py-20">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
              <p className="text-gray-600">Loading analytics...</p>
            </div>
          </div>
        )}

        {!loading && error && (
          <div className="text-center p-6 bg-amber-50 border border-amber-200 rounded-lg mb-8">
            <h2 className="text-amber-900 font-semibold mb-2">Sign in to view your personal analytics</h2>
            <p className="text-amber-800 text-sm mb-4">{error}</p>
            <div className="flex justify-center gap-3">
              <Button variant="primary" href="/login">
                Sign In
              </Button>
              <Button variant="outline" onClick={() => window.location.reload()}>
                Retry
              </Button>
            </div>
          </div>
        )}

        {!loading && !error && (
          <>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
              <div className="bg-white p-6 rounded-lg shadow border border-gray-200">
                <div className="text-gray-500 text-sm font-medium mb-1">Total Problems</div>
                <div className="text-3xl font-bold">{overview?.total_problems ?? 0}</div>
              </div>
              <div className="bg-white p-6 rounded-lg shadow border border-gray-200">
                <div className="text-gray-500 text-sm font-medium mb-1">AI Analyses</div>
                <div className="text-3xl font-bold">{overview?.total_analyses ?? 0}</div>
              </div>
              <div className="bg-white p-6 rounded-lg shadow border border-gray-200">
                <div className="text-gray-500 text-sm font-medium mb-1">Total Solutions</div>
                <div className="text-3xl font-bold">{overview?.total_solutions ?? 0}</div>
              </div>
              <div className="bg-white p-6 rounded-lg shadow border border-gray-200">
                <div className="text-gray-500 text-sm font-medium mb-1">Success Rate</div>
                <div className="text-3xl font-bold">{overview?.success_rate ?? 0}%</div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">
              <div className="bg-white p-6 rounded-lg shadow border border-gray-200">
                <h2 className="text-lg font-semibold mb-4">Difficulty Distribution</h2>
                <div className="space-y-3">
                  {Object.entries(overview?.difficulty_distribution || {}).map(([diff, count]) => (
                    <div key={diff} className="flex justify-between items-center p-2 bg-gray-50 rounded">
                      <span className="text-sm text-gray-700 capitalize">{diff}</span>
                      <span className="text-sm font-medium text-gray-900">{String(count)}</span>
                    </div>
                  ))}
                  {Object.keys(overview?.difficulty_distribution || {}).length === 0 && (
                    <p className="text-gray-500 text-sm text-center py-4">No data</p>
                  )}
                </div>
              </div>

              <div className="bg-white p-6 rounded-lg shadow border border-gray-200">
                <h2 className="text-lg font-semibold mb-4">Platform Distribution</h2>
                <div className="space-y-3">
                  {Object.entries(overview?.platform_distribution || {}).map(([platform, count]) => (
                    <div key={platform} className="flex justify-between items-center p-2 bg-gray-50 rounded">
                      <span className="text-sm text-gray-700 capitalize">{platform}</span>
                      <span className="text-sm font-medium text-gray-900">{String(count)}</span>
                    </div>
                  ))}
                  {Object.keys(overview?.platform_distribution || {}).length === 0 && (
                    <p className="text-gray-500 text-sm text-center py-4">No data</p>
                  )}
                </div>
              </div>

              <div className="bg-white p-6 rounded-lg shadow border border-gray-200">
                <h2 className="text-lg font-semibold mb-4">Approach Distribution</h2>
                <div className="space-y-3">
                  {Object.entries(overview?.approach_distribution || {}).map(([approach, count]) => (
                    <div key={approach} className="flex justify-between items-center p-2 bg-gray-50 rounded">
                      <span className="text-sm text-gray-700 capitalize">{approach.replace('_', ' ')}</span>
                      <span className="text-sm font-medium text-gray-900">{String(count)}</span>
                    </div>
                  ))}
                  {Object.keys(overview?.approach_distribution || {}).length === 0 && (
                    <p className="text-gray-500 text-sm text-center py-4">No data</p>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-lg shadow border border-gray-200 mb-8">
              <h2 className="text-lg font-semibold mb-4">Pattern Proficiency</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50">
                      <th className="px-4 py-3 text-sm font-semibold text-gray-600">Pattern</th>
                      <th className="px-4 py-3 text-sm font-semibold text-gray-600">Category</th>
                      <th className="px-4 py-3 text-sm font-semibold text-gray-600">Problems</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(patterns?.patterns || []).map((p: any, i: number) => (
                      <tr key={i} className="border-b border-gray-100">
                        <td className="px-4 py-3 text-sm text-gray-700">{p.name}</td>
                        <td className="px-4 py-3 text-sm text-gray-600">{p.category}</td>
                        <td className="px-4 py-3 text-sm text-gray-700">{p.problem_count}</td>
                      </tr>
                    ))}
                    {(patterns?.patterns || []).length === 0 && (
                      <tr>
                        <td colSpan={3} className="px-4 py-4 text-center text-gray-500">
                          No pattern data yet
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white p-6 rounded-lg shadow border border-gray-200">
              <h2 className="text-lg font-semibold mb-4">Learning Progress (Last 30 Days)</h2>
              <div className="h-64 w-full flex items-end gap-2 px-4 py-2 bg-gray-50 rounded border border-gray-100">
                {progress.map((day, i) => {
                  const maxCount = Math.max(...progress.map((d) => d.count))
                  const height = maxCount > 0 ? (day.count / maxCount) * 100 : 0
                  return (
                    <div key={i} className="flex-1 flex flex-col items-center justify-end gap-1">
                      <div
                        className="w-full bg-blue-600 rounded-t"
                        style={{ height: `${height}%` }}
                        title={`${day.date}: ${day.count}`}
                      ></div>
                      <span className="text-xs text-gray-500">{day.date}</span>
                    </div>
                  )
                })}
                {progress.length === 0 && (
                  <div className="flex items-center justify-center h-full text-gray-400 text-sm">
                    No progress data yet
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
