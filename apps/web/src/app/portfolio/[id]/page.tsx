'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { Navbar } from '@/components/Navbar'
import { Button } from '@/components/Button'
import { MotionCard } from '@/components/MotionCard'
import { get } from '@/lib/api'
import { Award, CheckCircle2, ExternalLink, Share2, ShieldCheck } from 'lucide-react'

interface PortfolioPlatform {
  platform: string
  handle: string
  is_verified: boolean
  profile_metadata: Record<string, any>
  verified_at: string | null
}

interface PortfolioPattern {
  name: string
  category: string | null
  problem_count: number
}

interface PortfolioSolve {
  problem_title: string
  platform: string | null
  problem_url: string | null
  difficulty: string | null
  tags: string[]
  status: string
  independent_attempt: boolean
  hint_count: number
  external_verified: boolean
  external_submission_id: string | null
  updated_at: string | null
}

interface PortfolioSocial {
  provider: string
  handle: string
  profile_url: string | null
}

interface PublicPortfolioResponse {
  user_id: string
  display_name: string
  member_since: string | null
  summary: {
    total_problems: number
    solved_independently: number
    externally_verified_ac: number
    independence_rate: number
    connected_platforms_count: number
    verified_handles_count: number
  }
  platforms: PortfolioPlatform[]
  social_identities?: PortfolioSocial[]
  patterns: PortfolioPattern[]
  verified_solves: PortfolioSolve[]
}

const PLATFORM_LABELS: Record<
  string,
  { name: string; badge: string; profileUrl: (h: string) => string }
> = {
  leetcode: {
    name: 'LeetCode',
    badge: 'bg-amber-500/15 text-amber-400 border-amber-500/35',
    profileUrl: (h) => `https://leetcode.com/u/${h}/`,
  },
  codeforces: {
    name: 'Codeforces',
    badge: 'bg-sky-500/15 text-sky-400 border-sky-500/35',
    profileUrl: (h) => `https://codeforces.com/profile/${h}`,
  },
  codechef: {
    name: 'CodeChef',
    badge: 'bg-orange-500/15 text-orange-400 border-orange-500/35',
    profileUrl: (h) => `https://www.codechef.com/users/${h}`,
  },
  gfg: {
    name: 'GeeksforGeeks',
    badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35',
    profileUrl: (h) => `https://www.geeksforgeeks.org/user/${h}/`,
  },
}

export default function PublicPortfolioPage() {
  const params = useParams()
  const userId = params.id as string

  const [portfolio, setPortfolio] = useState<PublicPortfolioResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    async function fetchPortfolio() {
      setLoading(true)
      setError('')
      try {
        const data = await get<PublicPortfolioResponse>(`/api/v1/public/portfolio/${userId}`)
        setPortfolio(data)
      } catch (err: any) {
        setError(err.message || 'Portfolio not found')
      } finally {
        setLoading(false)
      }
    }
    if (userId) {
      fetchPortfolio()
    }
  }, [userId])

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Ignore
    }
  }

  return (
    <div className="min-h-screen">
      <Navbar />

      <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {loading ? (
          <div className="flex justify-center py-24">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[var(--dia-accent)]" />
          </div>
        ) : error || !portfolio ? (
          <MotionCard className="rounded-2xl p-12 text-center max-w-lg mx-auto">
            <h1 className="text-xl font-bold text-[var(--dia-fg)] mb-2">Portfolio Unavailable</h1>
            <p className="text-sm text-[var(--dia-muted)] mb-6">
              {error || 'Candidate portfolio not found.'}
            </p>
            <Button variant="primary" href="/">
              Return to DIA Home
            </Button>
          </MotionCard>
        ) : (
          <div data-testid="recruiter-portfolio" className="space-y-6">
            {/* Executive Candidate Header */}
            <MotionCard className="rounded-2xl p-7">
              <div className="flex flex-col md:flex-row justify-between md:items-center gap-6">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-3">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 text-xs font-mono font-bold uppercase tracking-wider">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>DIA Verified Algorithmic Portfolio</span>
                    </span>
                    {portfolio.summary.verified_handles_count > 0 && (
                      <span className="px-3 py-1 rounded-md bg-[var(--dia-sub)] border border-[var(--dia-border)] text-[var(--dia-accent)] text-xs font-mono font-semibold">
                        {portfolio.summary.verified_handles_count} Ownership-Verified Handle
                        {portfolio.summary.verified_handles_count === 1 ? '' : 's'}
                      </span>
                    )}
                  </div>
                  <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-[var(--dia-fg)]">
                    {portfolio.display_name}
                  </h1>
                  <p className="text-sm text-[var(--dia-muted)] mt-1.5">
                    Public Engineering &amp; Problem-Solving Track Record
                    {portfolio.member_since
                      ? ` · Active since ${new Date(portfolio.member_since).toLocaleDateString('en-US', {
                          month: 'short',
                          year: 'numeric',
                        })}`
                      : ''}
                  </p>
                  {portfolio.social_identities && portfolio.social_identities.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-3">
                      {portfolio.social_identities.map((soc, idx) =>
                        soc.profile_url ? (
                          <a
                            key={idx}
                            href={soc.profile_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] text-xs font-mono font-semibold text-[var(--dia-fg)] hover:border-[var(--dia-accent)]"
                          >
                            <span>✓ {soc.provider.toUpperCase()}: {soc.handle}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          <span
                            key={idx}
                            className="px-2.5 py-1 rounded-lg bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] text-xs font-mono font-semibold text-[var(--dia-fg)]"
                          >
                            ✓ {soc.provider.toUpperCase()}: {soc.handle}
                          </span>
                        )
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-3 shrink-0">
                  <Button type="button" variant="outline" onClick={handleCopyLink}>
                    <Share2 className="w-3.5 h-3.5" />
                    <span>{copied ? 'Portfolio Link Copied' : 'Share Portfolio Link'}</span>
                  </Button>
                </div>
              </div>
            </MotionCard>

            {/* 4 Key Proof Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <MotionCard className="rounded-2xl p-6">
                <div className="text-xs font-mono font-bold uppercase tracking-wide text-[var(--dia-secondary)] mb-1">
                  Externally Verified Official ACs
                </div>
                <div
                  data-testid="stat-verified-ac"
                  className="text-3xl font-extrabold font-mono text-[var(--dia-fg)] tabular-nums"
                >
                  {portfolio.summary.externally_verified_ac}
                </div>
                <p className="text-xs text-[var(--dia-muted)] mt-1">
                  Confirmed via live platform submission APIs
                </p>
              </MotionCard>

              <MotionCard className="rounded-2xl p-6">
                <div className="text-xs font-mono font-bold uppercase tracking-wide text-[var(--dia-accent)] mb-1">
                  Solved Independently
                </div>
                <div className="text-3xl font-extrabold font-mono text-[var(--dia-fg)] tabular-nums">
                  {portfolio.summary.solved_independently}
                </div>
                <p className="text-xs text-[var(--dia-muted)] mt-1">
                  Completed with zero optimal code spoilers
                </p>
              </MotionCard>

              <MotionCard className="rounded-2xl p-6">
                <div className="text-xs font-mono font-bold uppercase tracking-wide text-[var(--dia-muted)] mb-1">
                  Independence Rate
                </div>
                <div className="text-3xl font-extrabold font-mono text-[var(--dia-fg)] tabular-nums">
                  {portfolio.summary.independence_rate}%
                </div>
                <p className="text-xs text-[var(--dia-muted)] mt-1">
                  Ratio of self-driven algorithmic solves
                </p>
              </MotionCard>

              <MotionCard className="rounded-2xl p-6">
                <div className="text-xs font-mono font-bold uppercase tracking-wide text-[var(--dia-muted)] mb-1">
                  Tracked Problems
                </div>
                <div className="text-3xl font-extrabold font-mono text-[var(--dia-fg)] tabular-nums">
                  {portfolio.summary.total_problems}
                </div>
                <p className="text-xs text-[var(--dia-muted)] mt-1">
                  Across {portfolio.summary.connected_platforms_count} connected judge platform
                  {portfolio.summary.connected_platforms_count === 1 ? '' : 's'}
                </p>
              </MotionCard>
            </div>

            {/* Connected Competitive Programming Handles */}
            <MotionCard className="rounded-2xl p-6">
              <div className="mb-4">
                <h2 className="text-base font-bold text-[var(--dia-fg)]">
                  Connected Competitive Programming Profiles
                </h2>
                <p className="text-xs text-[var(--dia-muted)]">
                  Direct links and live ratings synchronized from LeetCode, Codeforces, CodeChef, and GeeksforGeeks.
                </p>
              </div>

              {portfolio.platforms.length === 0 ? (
                <p className="text-sm text-[var(--dia-muted)] py-4">
                  No external competitive programming handles linked yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {portfolio.platforms.map((conn) => {
                    const def = PLATFORM_LABELS[conn.platform] || {
                      name: conn.platform.toUpperCase(),
                      badge: 'bg-[var(--dia-sub)] text-[var(--dia-fg)] border-[var(--dia-border-subtle)]',
                      profileUrl: () => '#',
                    }
                    const meta = conn.profile_metadata || {}

                    return (
                      <div
                        key={conn.platform}
                        className="rounded-xl border border-[var(--dia-border-subtle)] p-4 bg-[var(--dia-sub)] flex flex-col justify-between space-y-3"
                      >
                        <div>
                          <div className="flex justify-between items-center gap-2 mb-2">
                            <span
                              className={`px-2 py-0.5 rounded text-xs font-mono font-bold border ${def.badge}`}
                            >
                              {def.name}
                            </span>
                            {conn.is_verified ? (
                              <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 text-[11px] font-mono font-bold">
                                Verified Owner ✓
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-md bg-[var(--dia-surface-solid)] text-[var(--dia-muted)] text-[11px] font-mono">
                                Linked Handle
                              </span>
                            )}
                          </div>

                          <a
                            href={def.profileUrl(conn.handle)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-sm font-mono font-bold text-[var(--dia-accent)] hover:underline break-all"
                          >
                            <span>@{conn.handle}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>

                          <div className="mt-2 space-y-1 text-xs font-mono text-[var(--dia-muted)]">
                            {meta.rating != null && (
                              <div>
                                Rating:{' '}
                                <strong className="text-[var(--dia-fg)]">{meta.rating}</strong>
                                {meta.max_rating ? ` (Max ${meta.max_rating})` : ''}
                              </div>
                            )}
                            {meta.rank && (
                              <div className="capitalize">
                                Rank: <strong className="text-[var(--dia-fg)]">{meta.rank}</strong>
                              </div>
                            )}
                            {meta.stars && (
                              <div>
                                Stars: <strong className="text-[var(--dia-fg)]">{meta.stars}</strong>
                              </div>
                            )}
                            {meta.total_solved != null && (
                              <div>
                                Total Solved:{' '}
                                <strong className="text-[var(--dia-fg)]">{meta.total_solved}</strong>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </MotionCard>

            {/* Two-column layout: Pattern Mastery + Verified Solves Log */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <MotionCard className="rounded-2xl p-6">
                <h2 className="text-base font-bold text-[var(--dia-fg)] mb-1 inline-flex items-center gap-2">
                  <Award className="w-4 h-4 text-[var(--dia-accent)]" />
                  <span>Algorithmic Pattern Mastery</span>
                </h2>
                <p className="text-xs text-[var(--dia-muted)] mb-4">
                  Core DSA patterns analyzed and practiced in DIA.
                </p>

                {portfolio.patterns.length === 0 ? (
                  <p className="text-sm text-[var(--dia-muted)] py-4">
                    Pattern breakdown populates automatically as problems are analyzed.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {portfolio.patterns.map((pat, idx) => (
                      <div
                        key={idx}
                        className="flex justify-between items-center p-2.5 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)]"
                      >
                        <div>
                          <div className="text-sm font-semibold text-[var(--dia-fg)]">{pat.name}</div>
                          {pat.category && (
                            <div className="text-[11px] font-mono text-[var(--dia-muted)] capitalize">
                              {pat.category}
                            </div>
                          )}
                        </div>
                        <span className="px-2.5 py-1 rounded-md bg-[var(--dia-surface-solid)] border border-[var(--dia-border)] text-[var(--dia-accent)] text-xs font-mono font-bold">
                          {pat.problem_count} {pat.problem_count === 1 ? 'problem' : 'problems'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </MotionCard>

              <MotionCard className="lg:col-span-2 rounded-2xl overflow-hidden">
                <div className="p-6 border-b border-[var(--dia-border-subtle)]">
                  <h2 className="text-base font-bold text-[var(--dia-fg)]">
                    Verified Problem-Solving Evidence
                  </h2>
                  <p className="text-xs text-[var(--dia-muted)] mt-0.5">
                    Audit trail of solved problems, hint discipline, and external online-judge AC verification.
                  </p>
                </div>

                {portfolio.verified_solves.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[var(--dia-muted)]">
                    No solved problem records published yet.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--dia-border-subtle)]">
                    {portfolio.verified_solves.map((solve, idx) => (
                      <div
                        key={idx}
                        className="p-4 hover:bg-[var(--dia-sub)]/60 transition-colors flex flex-col sm:flex-row justify-between sm:items-center gap-3"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            {solve.problem_url ? (
                              <a
                                href={solve.problem_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-sm text-[var(--dia-accent)] hover:underline"
                              >
                                <span>{solve.problem_title}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            ) : (
                              <span className="font-semibold text-sm text-[var(--dia-fg)]">
                                {solve.problem_title}
                              </span>
                            )}
                            {solve.platform && (
                              <span className="px-2 py-0.5 rounded bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] text-[var(--dia-muted)] text-[11px] font-mono uppercase">
                                {solve.platform}
                              </span>
                            )}
                            {solve.difficulty && (
                              <span
                                className={`px-2 py-0.5 rounded border text-[11px] font-mono font-semibold capitalize ${
                                  solve.difficulty === 'easy'
                                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35'
                                    : solve.difficulty === 'medium'
                                      ? 'bg-amber-500/15 text-amber-400 border-amber-500/35'
                                      : 'bg-rose-500/15 text-rose-400 border-rose-500/35'
                                }`}
                              >
                                {solve.difficulty}
                              </span>
                            )}
                          </div>

                          {solve.tags && solve.tags.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mt-1.5">
                              {solve.tags.map((t, tIdx) => (
                                <span
                                  key={tIdx}
                                  className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[var(--dia-sub)] text-[var(--dia-muted)]"
                                >
                                  {t}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {solve.external_verified && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/35 text-xs font-mono font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>
                                ✓ Official AC
                                {solve.external_submission_id
                                  ? ` #${solve.external_submission_id}`
                                  : ''}
                              </span>
                            </span>
                          )}
                          {solve.status === 'solved_independently' ? (
                            <span className="px-2.5 py-1 rounded-md bg-[var(--dia-sub)] border border-[var(--dia-border)] text-[var(--dia-accent)] text-xs font-mono font-semibold">
                              Independent ({solve.hint_count} hints)
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-md bg-amber-500/15 border border-amber-500/35 text-amber-400 text-xs font-mono font-semibold">
                              Guided ({solve.hint_count} hints)
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </MotionCard>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
