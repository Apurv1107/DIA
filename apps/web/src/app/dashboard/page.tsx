'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { Button } from '@/components/Button'
import { MotionCard } from '@/components/MotionCard'
import { get } from '@/lib/api'
import { useAuth } from '@/hooks/useAuth'
import { AuthGate } from '@/components/AuthGate'
import { OnboardingTour } from '@/components/OnboardingTour'
import { Problem, LearningRecord } from '@/types'
import { Award, CheckCircle2, Compass, LayoutDashboard, PlusCircle } from 'lucide-react'

export default function Dashboard() {
  return (
    <AuthGate
      title="Sign in to open your DSA Command Center"
      description="Track imported LeetCode/Codeforces problems, unlock AI Brute Force → Optimal breakdowns, and schedule SM-2 spaced revisions."
    >
      <DashboardContent />
    </AuthGate>
  )
}

function DashboardContent() {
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
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mb-8">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[var(--dia-accent)] uppercase mb-1">
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>DSA Command Center</span>
            </div>
            <h1 className="text-3xl font-extrabold">Dashboard</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {user?.id && (
              <Button variant="outline" href={`/portfolio/${user.id}`}>
                <Award className="w-3.5 h-3.5" />
                <span>Public Recruiter Portfolio</span>
              </Button>
            )}
            <Button variant="outline" href="/problems">
              <Compass className="w-3.5 h-3.5" />
              <span>View Problems</span>
            </Button>
            <Button variant="primary" href="/problems/new">
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Import Problem</span>
            </Button>
          </div>
        </div>

        <OnboardingTour />

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <MotionCard className="p-6">
            <div className="text-[var(--dia-muted)] text-xs font-mono uppercase font-semibold mb-1">
              Total Problems
            </div>
            <div className="text-3xl font-extrabold font-mono text-[var(--dia-accent)]">
              {stats.totalProblems}
            </div>
          </MotionCard>

          <MotionCard className="p-6">
            <div className="text-[var(--dia-muted)] text-xs font-mono uppercase font-semibold mb-1">
              AI Analyses
            </div>
            <div className="text-3xl font-extrabold font-mono">{stats.totalAnalyses}</div>
          </MotionCard>

          <MotionCard className="p-6">
            <div className="text-[var(--dia-muted)] text-xs font-mono uppercase font-semibold mb-1">
              Independently Solved
            </div>
            <div className="text-3xl font-extrabold font-mono text-emerald-400">
              {stats.solvedIndependently}
            </div>
          </MotionCard>

          <MotionCard className="p-6">
            <div className="text-[var(--dia-muted)] text-xs font-mono uppercase font-semibold mb-1">
              Success Rate
            </div>
            <div className="text-3xl font-extrabold font-mono">{stats.successRate}%</div>
          </MotionCard>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <MotionCard className="overflow-hidden">
            <div className="p-4 border-b border-[var(--dia-border-subtle)]">
              <h2 className="text-lg font-bold">Recent Problems</h2>
            </div>
            <div className="p-4">
              {recentProblems.length === 0 ? (
                <p className="text-[var(--dia-muted)] text-center py-4 text-sm">No problems yet</p>
              ) : (
                <ul className="space-y-3">
                  {recentProblems.map((p) => (
                    <li
                      key={p.id}
                      className="flex justify-between items-start p-2.5 rounded-lg bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)]"
                    >
                      <div>
                        <a
                          href={`/problems/${p.id}`}
                          className="font-semibold text-[var(--dia-accent)] hover:underline"
                        >
                          {p.title}
                        </a>
                        <div className="text-xs font-mono text-[var(--dia-muted)] mt-1">
                          {p.platform || 'custom'} · {p.difficulty || 'medium'}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </MotionCard>

          <MotionCard className="overflow-hidden">
            <div className="p-4 border-b border-[var(--dia-border-subtle)]">
              <h2 className="text-lg font-bold">Recent Activity</h2>
            </div>
            <div className="p-4">
              {recentLearning.length === 0 ? (
                <p className="text-[var(--dia-muted)] text-center py-4 text-sm">
                  No activity recorded yet
                </p>
              ) : (
                <ul className="space-y-3">
                  {recentLearning.map((l) => (
                    <li
                      key={l.id}
                      className="flex justify-between items-center p-2.5 rounded-lg bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] text-xs"
                    >
                      <span className="font-mono font-semibold capitalize">
                        {l.status.replace(/_/g, ' ')}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[var(--dia-muted)]">
                        {l.external_verified && <CheckCircle2 className="w-3.5 h-3.5 text-[var(--dia-secondary)]" />}
                        {l.external_verified ? 'Official AC · ' : ''}
                        {l.hint_count} hints
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </MotionCard>
        </div>
      </div>
    </div>
  )
}
