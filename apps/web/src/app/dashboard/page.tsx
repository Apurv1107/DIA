'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { Button } from '@/components/Button'
import { getSupabase } from '@/lib/supabase'
import { Problem, LearningRecord } from '@/types'

export default function Dashboard() {
  const [stats, setStats] = useState({
    totalProblems: 0,
    totalAnalyses: 0,
    solvedIndependently: 0,
    successRate: 0,
  })
  const [recentProblems, setRecentProblems] = useState<Problem[]>([])
  const [recentLearning, setRecentLearning] = useState<LearningRecord[]>([])

  useEffect(() => {
    const supabase = getSupabase()
    if (!supabase) return

    loadStats(supabase)
    loadRecent(supabase)

    async function loadStats(sb: NonNullable<typeof supabase>) {
      const { count: problemCount } = await sb
        .from('problems')
        .select('*', { head: true })

      const { count: analysisCount } = await sb
        .from('problem_analyses')
        .select('*', { head: true })

      const { data: learning } = await sb
        .from('learning_records')
        .select('*')
        .eq('status', 'solved_independently')

      setStats({
        totalProblems: problemCount || 0,
        totalAnalyses: analysisCount || 0,
        solvedIndependently: learning?.length || 0,
        successRate: problemCount ? Math.round(((learning?.length || 0) / problemCount) * 100) : 0,
      })
    }

    async function loadRecent(sb: NonNullable<typeof supabase>) {
      const { data: problems } = await sb
        .from('problems')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(5)

      const { data: learning } = await sb
        .from('learning_records')
        .select('*')
        .order('updated_at', { ascending: false })
        .limit(5)

      setRecentProblems(problems || [])
      setRecentLearning(learning || [])
    }
  }, [])

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
          <Button variant="primary" asChild>
            <a href="/problems/new">Import Problem</a>
          </Button>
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
