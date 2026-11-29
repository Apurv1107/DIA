'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { Button } from '@/components/Button'
import { get } from '@/lib/api'
import { useAuth } from '@/hooks/useAuth'
import { Problem, LearningRecord } from '@/types'

export default function Dashboard() {
  const { user } = useAuth()
  const [stats, setStats] = useState({
    totalProblems: 0,
    totalAnalyses: 0,
    solvedIndependently: 0,
    successRate: 0,
  })
  const [recentProblems, setRecentProblems] = useState<Problem[]>([])
  const [recentLearning, setRecentLearning] = useState<LearningRecord[]>([])

  useEffect(() => {
    async function loadDashboard() {
      try {
        const [analytics, problems, learning] = await Promise.all([
          get<{
            total_problems: number
            total_analyses: number
            solved_independently: number
            success_rate: number
          }>('/api/v1/analytics'),
          get<Problem[]>('/api/v1/problems?limit=5'),
          get<LearningRecord[]>('/api/v1/learning-records?limit=5'),
        ])
        setStats({
          totalProblems: analytics.total_problems || 0,
          totalAnalyses: analytics.total_analyses || 0,
          solvedIndependently: analytics.solved_independently || 0,
          successRate: analytics.success_rate || 0,
        })
        setRecentProblems(problems || [])
        setRecentLearning(learning || [])
      } catch {
        // Unauthenticated or API unavailable; leave empty state
      }
    }

    loadDashboard()
  }, [])

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
          <div className="flex flex-wrap gap-2">
            {user?.id && (
              <Button variant="outline" href={`/portfolio/${user.id}`}>
                Public Recruiter Portfolio
              </Button>
            )}
            <Button variant="outline" href="/problems">
              View Problems
            </Button>
            <Button variant="primary" href="/problems/new">
              Import Problem
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <div className="bg-white p-6 rounded-lg shadow border border-gray-200">
            <div className="text-gray-500 text-sm font-medium mb-1">Total Problems</div>
            <div className="text-3xl font-bold">{stats.totalProblems}</div>
          </div>
          <div className="bg-white p-6 rounded-lg shadow border border-gray-200">
            <div className="text-gray-500 text-sm font-medium mb-1">AI Analyses</div>
            <div className="text-3xl font-bold">{stats.totalAnalyses}</div>
          </div>
          <div className="bg-white p-6 rounded-lg shadow border border-gray-200">
            <div className="text-gray-500 text-sm font-medium mb-1">Independently Solved</div>
            <div className="text-3xl font-bold">{stats.solvedIndependently}</div>
          </div>
          <div className="bg-white p-6 rounded-lg shadow border border-gray-200">
            <div className="text-gray-500 text-sm font-medium mb-1">Success Rate</div>
            <div className="text-3xl font-bold">{stats.successRate}%</div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="bg-white rounded-lg shadow border border-gray-200 overflow-hidden">
            <div className="p-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold">Recent Problems</h2>
            </div>
            <div className="p-4">
              {recentProblems.length === 0 ? (
                <p className="text-gray-500 text-center py-4">No problems yet</p>
              ) : (
                <ul className="space-y-3">
                  {recentProblems.map((p) => (
                    <li key={p.id} className="flex justify-between items-start">
                      <div>
                        <a
                          href={`/problems/${p.id}`}
                          className="font-medium text-blue-600 hover:underline"
                        >
                          {p.title}
                        </a>
                        <div className="text-xs text-gray-500 mt-1">
                          {p.platform} · {p.difficulty}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="bg-white rounded-lg shadow border border-gray-200 overflow-hidden">
            <div className="p-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold">Recent Activity</h2>
            </div>
            <div className="p-4">
              {recentLearning.length === 0 ? (
                <p className="text-gray-500 text-center py-4">No activity yet</p>
              ) : (
                <ul className="space-y-3">
                  {recentLearning.map((r) => (
                    <li key={r.id} className="flex justify-between items-center">
                      <span className="text-sm">{r.status.replace(/_/g, ' ')}</span>
                      <span className="text-xs text-gray-500">
                        {r.confidence_rating ? `Confidence: ${r.confidence_rating}/5` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
