'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { Button } from '@/components/Button'
import { MotionCard } from '@/components/MotionCard'
import { get } from '@/lib/api'
import { useAuth } from '@/hooks/useAuth'
import { AuthGate } from '@/components/AuthGate'
import { Problem, LearningRecord, PlatformConnection } from '@/types'
import {
  Award,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  Code2,
  Compass,
  Copy,
  Cpu,
  LayoutDashboard,
  Link2,
  PlusCircle,
  RotateCcw,
  Sparkles,
} from 'lucide-react'

interface PatternStat {
  name: string
  category: string | null
  problem_count: number
}

interface RevisionItem {
  id: string
  problem_id: string
  problem_title: string
  platform: string | null
  difficulty: string | null
  status: string
  confidence_rating: number | null
  next_revision_at: string | null
  is_due: boolean
}

const KNOWN_JUDGES = [
  { key: 'leetcode', label: 'LeetCode' },
  { key: 'codeforces', label: 'Codeforces' },
  { key: 'codechef', label: 'CodeChef' },
  { key: 'gfg', label: 'GeeksforGeeks' },
]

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
    externallyVerified: 0,
    successRate: 0,
    difficultyDistribution: {} as Record<string, number>,
  })
  const [patterns, setPatterns] = useState<PatternStat[]>([])
  const [revisions, setRevisions] = useState<RevisionItem[]>([])
  const [connections, setConnections] = useState<PlatformConnection[]>([])
  const [recentProblems, setRecentProblems] = useState<Problem[]>([])
  const [recentLearning, setRecentLearning] = useState<LearningRecord[]>([])
  const [copiedPortfolio, setCopiedPortfolio] = useState(false)

  useEffect(() => {
    async function loadDashboard() {
      const results = await Promise.allSettled([
        get<{
          total_problems: number
          total_analyses: number
          solved_independently: number
          externally_verified?: number
          success_rate: number
          difficulty_distribution?: Record<string, number>
        }>('/api/v1/analytics'),
        get<{ patterns: PatternStat[] }>('/api/v1/analytics/patterns'),
        get<RevisionItem[]>('/api/v1/revisions?include_upcoming=true'),
        get<PlatformConnection[]>('/api/v1/platforms/connections'),
        get<Problem[]>('/api/v1/problems?limit=6'),
        get<LearningRecord[]>('/api/v1/learning-records?limit=6'),
      ])

      const [analyticsRes, patternsRes, revisionsRes, connRes, problemsRes, learningRes] = results

      if (analyticsRes.status === 'fulfilled' && analyticsRes.value) {
        const a = analyticsRes.value
        setStats({
          totalProblems: a.total_problems || 0,
          totalAnalyses: a.total_analyses || 0,
          solvedIndependently: a.solved_independently || 0,
          externallyVerified: a.externally_verified || 0,
          successRate: a.success_rate || 0,
          difficultyDistribution: a.difficulty_distribution || {},
        })
      }
      if (patternsRes.status === 'fulfilled' && patternsRes.value?.patterns) {
        setPatterns(patternsRes.value.patterns)
      }
      if (revisionsRes.status === 'fulfilled' && Array.isArray(revisionsRes.value)) {
        setRevisions(revisionsRes.value)
      }
      if (connRes.status === 'fulfilled' && Array.isArray(connRes.value)) {
        setConnections(connRes.value)
      }
      if (problemsRes.status === 'fulfilled' && Array.isArray(problemsRes.value)) {
        setRecentProblems(problemsRes.value)
      }
      if (learningRes.status === 'fulfilled' && Array.isArray(learningRes.value)) {
        setRecentLearning(learningRes.value)
      }
    }

    void loadDashboard()
  }, [])

  const dueRevisions = revisions.filter((r) => r.is_due)
  const queuePreview = (dueRevisions.length > 0 ? dueRevisions : revisions).slice(0, 4)

  const easyCount = stats.difficultyDistribution.easy || 0
  const medCount = stats.difficultyDistribution.medium || 0
  const hardCount = stats.difficultyDistribution.hard || 0
  const diffTotal = Math.max(1, easyCount + medCount + hardCount)

  const connMap: Record<string, PlatformConnection> = {}
  for (const c of connections) {
    connMap[c.platform.toLowerCase()] = c
  }

  async function handleCopyPortfolio() {
    if (!user?.id || typeof window === 'undefined') return
    const url = `${window.location.origin}/portfolio/${user.id}`
    try {
      await navigator.clipboard.writeText(url)
      setCopiedPortfolio(true)
      setTimeout(() => setCopiedPortfolio(false), 1800)
    } catch {
      // Clipboard blocked
    }
  }

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Personalized Command Center Header */}
        <div className="flex flex-col lg:flex-row justify-between lg:items-center gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[var(--dia-accent)] uppercase mb-1">
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>DSA Command Center</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--dia-fg)]">
              Welcome back, {user?.full_name || user?.email?.split('@')[0] || 'Scholar'}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--dia-muted)] mt-1">
              Track pattern mastery, clear due SM-2 revisions, verify official judge solves, and jump straight into practice.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {user?.id && (
              <>
                <Button variant="outline" size="sm" onClick={handleCopyPortfolio}>
                  {copiedPortfolio ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedPortfolio ? 'Link Copied' : 'Copy Portfolio URL'}</span>
                </Button>
                <Button variant="outline" size="sm" href={`/portfolio/${user.id}`}>
                  <Award className="w-3.5 h-3.5" />
                  <span>Recruiter Portfolio</span>
                </Button>
              </>
            )}
            <Button variant="outline" size="sm" href="/playground">
              <Code2 className="w-3.5 h-3.5" />
              <span>Code Editor</span>
            </Button>
            <div data-tour="dash-import" className="inline-flex">
              <Button variant="primary" size="sm" href="/problems/new">
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Import Problem</span>
              </Button>
            </div>
          </div>
        </div>

        {/* 6-KPI Stat Strip */}
        <div data-tour="dash-kpis" className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          <MotionCard className="p-5">
            <div className="text-[var(--dia-muted)] text-[11px] font-mono uppercase font-semibold mb-1">
              Total Problems
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold font-mono text-[var(--dia-accent)]">
              {stats.totalProblems}
            </div>
          </MotionCard>

          <MotionCard className="p-5">
            <div className="text-[var(--dia-muted)] text-[11px] font-mono uppercase font-semibold mb-1">
              AI Analyses
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold font-mono">{stats.totalAnalyses}</div>
          </MotionCard>

          <MotionCard className="p-5">
            <div className="text-[var(--dia-muted)] text-[11px] font-mono uppercase font-semibold mb-1">
              Solo Solved
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold font-mono text-emerald-400">
              {stats.solvedIndependently}
            </div>
          </MotionCard>

          <MotionCard className="p-5">
            <div className="text-[var(--dia-muted)] text-[11px] font-mono uppercase font-semibold mb-1">
              Verified AC
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold font-mono text-[var(--dia-secondary)]">
              {stats.externallyVerified}
            </div>
          </MotionCard>

          <MotionCard className="p-5">
            <div className="text-[var(--dia-muted)] text-[11px] font-mono uppercase font-semibold mb-1">
              Revisions Due
            </div>
            <div
              className={`text-2xl sm:text-3xl font-extrabold font-mono ${
                dueRevisions.length > 0 ? 'text-amber-400' : 'text-[var(--dia-fg)]'
              }`}
            >
              {dueRevisions.length}
            </div>
          </MotionCard>

          <MotionCard className="p-5">
            <div className="text-[var(--dia-muted)] text-[11px] font-mono uppercase font-semibold mb-1">
              Success Rate
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold font-mono">{stats.successRate}%</div>
          </MotionCard>
        </div>

        {/* Spaced-Repetition Queue + Difficulty & Pattern Mastery */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <MotionCard className="overflow-hidden">
            <div data-tour="dash-revisions" className="p-4 border-b border-[var(--dia-border-subtle)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-[var(--dia-accent)]" />
                <h2 className="text-base font-bold">
                  {dueRevisions.length > 0 ? 'Due for SM-2 Review' : 'Upcoming Spaced Revisions'}
                </h2>
              </div>
              <Button variant="ghost" size="sm" href="/revisions">
                Open Full Queue
              </Button>
            </div>
            <div className="p-4">
              {queuePreview.length === 0 ? (
                <div className="text-center py-6 space-y-2">
                  <p className="text-sm text-[var(--dia-muted)]">
                    No revisions scheduled yet. Log confidence on any problem to start SM-2 scheduling.
                  </p>
                  <Button variant="outline" size="sm" href="/problems">
                    Browse Problems
                  </Button>
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {queuePreview.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)]"
                    >
                      <div className="min-w-0">
                        <a
                          href={`/problems/${item.problem_id}`}
                          className="font-semibold text-sm text-[var(--dia-fg)] hover:text-[var(--dia-accent)] truncate block"
                        >
                          {item.problem_title}
                        </a>
                        <div className="text-[11px] font-mono text-[var(--dia-muted)] mt-0.5 flex flex-wrap gap-2">
                          <span>{item.platform || 'custom'}</span>
                          <span>· {item.difficulty || 'medium'}</span>
                          {item.confidence_rating != null && <span>· conf {item.confidence_rating}/5</span>}
                          <span className={item.is_due ? 'text-amber-400 font-bold' : ''}>
                            · {item.is_due ? 'DUE NOW' : item.next_revision_at ? new Date(item.next_revision_at).toLocaleDateString() : 'scheduled'}
                          </span>
                        </div>
                      </div>
                      <Button variant="primary" size="sm" href={`/problems/${item.problem_id}`}>
                        Review
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </MotionCard>

          <MotionCard className="overflow-hidden">
            <div className="p-4 border-b border-[var(--dia-border-subtle)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[var(--dia-accent)]" />
                <h2 className="text-base font-bold">Difficulty Mix &amp; Top Patterns</h2>
              </div>
              <Button variant="ghost" size="sm" href="/analytics">
                Full Analytics
              </Button>
            </div>
            <div className="p-4 space-y-4">
              {/* Difficulty Breakdown Bars */}
              <div className="space-y-2">
                {[
                  { label: 'Easy', count: easyCount, color: 'bg-emerald-500' },
                  { label: 'Medium', count: medCount, color: 'bg-amber-500' },
                  { label: 'Hard', count: hardCount, color: 'bg-rose-500' },
                ].map((bar) => (
                  <div key={bar.label} className="space-y-1">
                    <div className="flex justify-between text-xs font-mono">
                      <span className="text-[var(--dia-fg)] font-semibold">{bar.label}</span>
                      <span className="text-[var(--dia-muted)]">{bar.count}</span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--dia-sub)] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${bar.color}`}
                        style={{ width: `${Math.round((bar.count / diffTotal) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Top Pattern Pills */}
              <div className="pt-2 border-t border-[var(--dia-border-subtle)]">
                <div className="text-[11px] font-mono uppercase text-[var(--dia-muted)] mb-2">
                  Top Practiced Patterns
                </div>
                {patterns.length === 0 ? (
                  <p className="text-xs text-[var(--dia-muted)]">
                    Run AI Analysis on a problem to populate pattern mastery insights.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {patterns.slice(0, 6).map((pat) => (
                      <span
                        key={pat.name}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] text-xs font-mono"
                      >
                        <span className="font-semibold text-[var(--dia-fg)]">{pat.name}</span>
                        <span className="text-[var(--dia-accent)] font-bold">×{pat.problem_count}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </MotionCard>
        </div>

        {/* Connected Judges + Quick Studio Launchpad */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <MotionCard className="p-5 space-y-3">
            <div data-tour="dash-judges" className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Link2 className="w-4 h-4 text-[var(--dia-accent)]" />
                <h2 className="text-base font-bold">Connected Coding Judges</h2>
              </div>
              <Button variant="ghost" size="sm" href="/platforms">
                Manage Handles
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {KNOWN_JUDGES.map((judge) => {
                const conn = connMap[judge.key]
                return (
                  <div
                    key={judge.key}
                    className="p-3 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[var(--dia-fg)]">{judge.label}</div>
                      <div className="text-[11px] font-mono text-[var(--dia-muted)] truncate">
                        {conn ? `@${conn.handle}` : 'Not linked'}
                      </div>
                    </div>
                    {conn ? (
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded font-semibold ${
                          conn.is_verified
                            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                            : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                        }`}
                      >
                        {conn.is_verified ? 'Verified' : 'Linked'}
                      </span>
                    ) : (
                      <a
                        href="/platforms"
                        className="text-[11px] font-mono text-[var(--dia-accent)] hover:underline"
                      >
                        Link
                      </a>
                    )}
                  </div>
                )
              })}
            </div>
          </MotionCard>

          <MotionCard className="p-5 space-y-3">
            <div data-tour="dash-launchpad" className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--dia-accent)]" />
              <h2 className="text-base font-bold">Studio Quick Launchpad</h2>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <a
                href="/visualizers"
                className="p-3 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] hover:border-[var(--dia-accent)] transition-colors space-y-1"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--dia-fg)]">
                  <Cpu className="w-3.5 h-3.5 text-[var(--dia-accent)]" />
                  <span>Visualizers Lab</span>
                </div>
                <p className="text-[11px] text-[var(--dia-muted)]">Array, Graph, BST &amp; 2D DP engines</p>
              </a>

              <a
                href="/playground"
                className="p-3 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] hover:border-[var(--dia-accent)] transition-colors space-y-1"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--dia-fg)]">
                  <Code2 className="w-3.5 h-3.5 text-[var(--dia-accent)]" />
                  <span>Multi-Language IDE</span>
                </div>
                <p className="text-[11px] text-[var(--dia-muted)]">9 languages + Local OS Kernel</p>
              </a>

              <a
                href="/explore"
                className="p-3 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] hover:border-[var(--dia-accent)] transition-colors space-y-1"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--dia-fg)]">
                  <Compass className="w-3.5 h-3.5 text-[var(--dia-accent)]" />
                  <span>Pattern Guides</span>
                </div>
                <p className="text-[11px] text-[var(--dia-muted)]">5-rung hints &amp; 3-stage code</p>
              </a>

              <a
                href="/cheatsheets"
                className="p-3 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] hover:border-[var(--dia-accent)] transition-colors space-y-1"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--dia-fg)]">
                  <BookOpen className="w-3.5 h-3.5 text-[var(--dia-accent)]" />
                  <span>DSA Cheat Sheets</span>
                </div>
                <p className="text-[11px] text-[var(--dia-muted)]">Complexity matrix &amp; Fast I/O</p>
              </a>
            </div>
          </MotionCard>
        </div>

        {/* Recent Problems & Recent Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <MotionCard className="overflow-hidden">
            <div className="p-4 border-b border-[var(--dia-border-subtle)] flex items-center justify-between">
              <h2 className="text-base font-bold">Recent Problems</h2>
              <Button variant="ghost" size="sm" href="/problems">
                View All
              </Button>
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
              <h2 className="text-base font-bold">Recent Activity</h2>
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
                      <a
                        href={`/problems/${l.problem_id}`}
                        className="font-mono font-semibold capitalize hover:text-[var(--dia-accent)]"
                      >
                        {l.status.replace(/_/g, ' ')}
                      </a>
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
