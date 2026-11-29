'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { Navbar } from '@/components/Navbar'
import { Button } from '@/components/Button'
import { get } from '@/lib/api'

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
    badge: 'bg-amber-100 text-amber-900 border-amber-200',
    profileUrl: (h) => `https://leetcode.com/u/${h}/`,
  },
  codeforces: {
    name: 'Codeforces',
    badge: 'bg-blue-100 text-blue-900 border-blue-200',
    profileUrl: (h) => `https://codeforces.com/profile/${h}`,
  },
  codechef: {
    name: 'CodeChef',
    badge: 'bg-orange-100 text-orange-900 border-orange-200',
    profileUrl: (h) => `https://www.codechef.com/users/${h}`,
  },
  gfg: {
    name: 'GeeksforGeeks',
    badge: 'bg-emerald-100 text-emerald-900 border-emerald-200',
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
      // Ignore clipboard failure
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />

      <div className="max-w-6xl mx-auto px-6 py-10">
        {loading ? (
          <div className="flex justify-center py-24">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          </div>
        ) : error || !portfolio ? (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-12 text-center max-w-lg mx-auto">
            <h1 className="text-xl font-bold text-gray-900 mb-2">Portfolio Unavailable</h1>
            <p className="text-sm text-gray-600 mb-6">{error || 'Candidate portfolio not found.'}</p>
            <Button variant="primary" href="/">
              Return to DIA Home
            </Button>
          </div>
        ) : (
          <div data-testid="recruiter-portfolio" className="space-y-8">
            {/* Executive Candidate Header */}
            <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white rounded-2xl p-8 shadow-lg">
              <div className="flex flex-col md:flex-row justify-between md:items-center gap-6">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-3">
                    <span className="px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-bold uppercase tracking-wider">
                      ✓ DIA Verified Algorithmic Portfolio
                    </span>
                    {portfolio.summary.verified_handles_count > 0 && (
                      <span className="px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/40 text-blue-200 text-xs font-semibold">
                        {portfolio.summary.verified_handles_count} Ownership-Verified Handle
                        {portfolio.summary.verified_handles_count === 1 ? '' : 's'}
                      </span>
                    )}
                  </div>
                  <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight">
                    {portfolio.display_name}
                  </h1>
                  <p className="text-sm text-blue-200 mt-1.5">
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
                            className="px-2.5 py-1 rounded-md bg-white/10 border border-white/20 text-xs font-semibold text-white hover:bg-white/20"
                          >
                            ✓ {soc.provider.toUpperCase()}: {soc.handle} &#8599;
                          </a>
                        ) : (
                          <span
                            key={idx}
                            className="px-2.5 py-1 rounded-md bg-white/10 border border-white/20 text-xs font-semibold text-white"
                          >
                            ✓ {soc.provider.toUpperCase()}: {soc.handle}
                          </span>
                        )
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-3 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleCopyLink}
                    className="bg-white/10 border-white/25 text-white hover:bg-white/20"
                  >
                    {copied ? '✓ Portfolio Link Copied' : 'Share Portfolio Link'}
                  </Button>
                </div>
              </div>
            </div>

            {/* 4 Key Proof Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <div className="bg-white rounded-xl border border-emerald-200 p-6 shadow-sm">
                <div className="text-xs font-bold uppercase tracking-wide text-emerald-700 mb-1">
                  Externally Verified Official ACs
                </div>
                <div
                  data-testid="stat-verified-ac"
                  className="text-3xl font-extrabold text-gray-900"
                >
                  {portfolio.summary.externally_verified_ac}
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  Confirmed via live platform submission APIs
                </p>
              </div>

              <div className="bg-white rounded-xl border border-blue-200 p-6 shadow-sm">
                <div className="text-xs font-bold uppercase tracking-wide text-blue-700 mb-1">
                  Solved Independently
                </div>
                <div className="text-3xl font-extrabold text-gray-900">
                  {portfolio.summary.solved_independently}
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  Completed with zero optimal code spoilers
                </p>
              </div>

              <div className="bg-white rounded-xl border border-indigo-200 p-6 shadow-sm">
                <div className="text-xs font-bold uppercase tracking-wide text-indigo-700 mb-1">
                  Independence Rate
                </div>
                <div className="text-3xl font-extrabold text-gray-900">
                  {portfolio.summary.independence_rate}%
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  Ratio of self-driven algorithmic solves
                </p>
              </div>

              <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
                <div className="text-xs font-bold uppercase tracking-wide text-gray-600 mb-1">
                  Tracked Problems
                </div>
                <div className="text-3xl font-extrabold text-gray-900">
                  {portfolio.summary.total_problems}
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  Across {portfolio.summary.connected_platforms_count} connected judge platform
                  {portfolio.summary.connected_platforms_count === 1 ? '' : 's'}
                </p>
              </div>
            </div>

            {/* Connected Competitive Programming Handles */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
              <div className="flex justify-between items-center mb-4">
                <div>
                  <h2 className="text-lg font-bold text-gray-900">
                    Connected Competitive Programming Profiles
                  </h2>
                  <p className="text-xs text-gray-500">
                    Direct links and live ratings synchronized from LeetCode, Codeforces, CodeChef, and GeeksforGeeks.
                  </p>
                </div>
              </div>

              {portfolio.platforms.length === 0 ? (
                <p className="text-sm text-gray-500 py-4">
                  No external competitive programming handles linked yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {portfolio.platforms.map((conn) => {
                    const def = PLATFORM_LABELS[conn.platform] || {
                      name: conn.platform.toUpperCase(),
                      badge: 'bg-gray-100 text-gray-800 border-gray-200',
                      profileUrl: () => '#',
                    }
                    const meta = conn.profile_metadata || {}

                    return (
                      <div
                        key={conn.platform}
                        className="rounded-lg border border-gray-200 p-4 bg-slate-50/70 flex flex-col justify-between space-y-3"
                      >
                        <div>
                          <div className="flex justify-between items-center gap-2 mb-2">
                            <span
                              className={`px-2 py-0.5 rounded text-xs font-bold border ${def.badge}`}
                            >
                              {def.name}
                            </span>
                            {conn.is_verified ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                                Verified Owner ✓
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-gray-200 text-gray-700 text-[11px] font-medium">
                                Linked Handle
                              </span>
                            )}
                          </div>

                          <a
                            href={def.profileUrl(conn.handle)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm font-bold text-blue-700 hover:underline break-all"
                          >
                            @{conn.handle} &#8599;
                          </a>

                          <div className="mt-2 space-y-1 text-xs text-gray-600">
                            {meta.rating != null && (
                              <div>
                                Rating:{' '}
                                <strong className="text-gray-900">{meta.rating}</strong>
                                {meta.max_rating ? ` (Max ${meta.max_rating})` : ''}
                              </div>
                            )}
                            {meta.rank && (
                              <div className="capitalize">
                                Rank: <strong className="text-gray-900">{meta.rank}</strong>
                              </div>
                            )}
                            {meta.stars && (
                              <div>
                                Stars: <strong className="text-gray-900">{meta.stars}</strong>
                              </div>
                            )}
                            {meta.total_solved != null && (
                              <div>
                                Total Solved:{' '}
                                <strong className="text-gray-900">{meta.total_solved}</strong>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Two-column layout: Pattern Mastery + Verified Solves Log */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* DSA Pattern Mastery Matrix */}
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
                <h2 className="text-lg font-bold text-gray-900 mb-1">
                  Algorithmic Pattern Mastery
                </h2>
                <p className="text-xs text-gray-500 mb-4">
                  Core DSA patterns analyzed and practiced in DIA.
                </p>

                {portfolio.patterns.length === 0 ? (
                  <p className="text-sm text-gray-500 py-4">
                    Pattern breakdown populates automatically as problems are analyzed.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {portfolio.patterns.map((pat, idx) => (
                      <div
                        key={idx}
                        className="flex justify-between items-center p-2.5 rounded-lg bg-slate-50 border border-slate-200/80"
                      >
                        <div>
                          <div className="text-sm font-semibold text-gray-900">{pat.name}</div>
                          {pat.category && (
                            <div className="text-[11px] text-gray-500 capitalize">
                              {pat.category}
                            </div>
                          )}
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-800 text-xs font-bold">
                          {pat.problem_count} {pat.problem_count === 1 ? 'problem' : 'problems'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Verified Solved Problems Table */}
              <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="p-6 border-b border-gray-200">
                  <h2 className="text-lg font-bold text-gray-900">
                    Verified Problem-Solving Evidence
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Audit trail of solved problems, hint discipline, and external online-judge AC verification.
                  </p>
                </div>

                {portfolio.verified_solves.length === 0 ? (
                  <div className="p-8 text-center text-sm text-gray-500">
                    No solved problem records published yet.
                  </div>
                ) : (
                  <div className="divide-y divide-gray-100">
                    {portfolio.verified_solves.map((solve, idx) => (
                      <div
                        key={idx}
                        className="p-4 hover:bg-slate-50/80 transition-colors flex flex-col sm:flex-row justify-between sm:items-center gap-3"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            {solve.problem_url ? (
                              <a
                                href={solve.problem_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-semibold text-sm text-blue-700 hover:underline"
                              >
                                {solve.problem_title} &#8599;
                              </a>
                            ) : (
                              <span className="font-semibold text-sm text-gray-900">
                                {solve.problem_title}
                              </span>
                            )}
                            {solve.platform && (
                              <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 text-[11px] font-medium uppercase">
                                {solve.platform}
                              </span>
                            )}
                            {solve.difficulty && (
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-semibold capitalize ${
                                  solve.difficulty === 'easy'
                                    ? 'bg-green-100 text-green-800'
                                    : solve.difficulty === 'medium'
                                      ? 'bg-yellow-100 text-yellow-800'
                                      : 'bg-red-100 text-red-800'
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
                                  className="text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600"
                                >
                                  {t}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {solve.external_verified && (
                            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-bold">
                              ✓ Official AC
                              {solve.external_submission_id
                                ? ` #${solve.external_submission_id}`
                                : ''}
                            </span>
                          )}
                          {solve.status === 'solved_independently' ? (
                            <span className="px-2.5 py-1 rounded-full bg-blue-100 text-blue-800 text-xs font-semibold">
                              Independent ({solve.hint_count} hints)
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold">
                              Guided ({solve.hint_count} hints)
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
