'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { Button } from '@/components/Button'
import { get, post } from '@/lib/api'
import { Problem, CatalogProblem } from '@/types'
import { useRouter } from 'next/navigation'

interface IngestURLResponse {
  platform: string
  confidence: number
  problem_identifier: string | null
  title: string | null
  description: string | null
  difficulty: string | null
  constraints: string[]
  examples: unknown[]
  tags: string[]
  company_tags?: string[]
  rating?: number | null
  problem_url: string
  fetched: boolean
}

export default function NewProblemPage() {
  // URL Import state
  const [importUrl, setImportUrl] = useState('')
  const [fetchingUrl, setFetchingUrl] = useState(false)
  const [fetchMessage, setFetchMessage] = useState('')

  // Live Multi-Platform Catalog Browser state
  const [showCatalog, setShowCatalog] = useState(false)
  const [catalogPlatform, setCatalogPlatform] = useState('all')
  const [catalogDiff, setCatalogDiff] = useState('all')
  const [catalogSearch, setCatalogSearch] = useState('')
  const [catalogItems, setCatalogItems] = useState<CatalogProblem[]>([])
  const [loadingCatalog, setLoadingCatalog] = useState(false)

  // Problem Form state
  const [title, setTitle] = useState('')
  const [platform, setPlatform] = useState('')
  const [problemUrl, setProblemUrl] = useState('')
  const [description, setDescription] = useState('')
  const [difficulty, setDifficulty] = useState('easy')
  const [constraintsText, setConstraintsText] = useState('')
  const [tagsText, setTagsText] = useState('')
  const [examples, setExamples] = useState<unknown[]>([])

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const router = useRouter()

  async function loadCatalog() {
    setLoadingCatalog(true)
    try {
      const params = new URLSearchParams({
        platform: catalogPlatform,
        difficulty: catalogDiff,
        search: catalogSearch.trim(),
        limit: '12',
      })
      const rows = await get<CatalogProblem[]>(`/api/v1/ingest/catalog?${params.toString()}`)
      setCatalogItems(rows || [])
    } catch {
      setCatalogItems([])
    } finally {
      setLoadingCatalog(false)
    }
  }

  useEffect(() => {
    if (showCatalog) {
      loadCatalog()
    }
  }, [showCatalog, catalogPlatform, catalogDiff])

  async function ingestUrlString(targetUrl: string) {
    if (!targetUrl.trim()) return
    setError('')
    setFetchMessage('')
    setFetchingUrl(true)
    setImportUrl(targetUrl)

    try {
      const data = await post<IngestURLResponse>('/api/v1/ingest/url', {
        problem_url: targetUrl.trim(),
      })

      setProblemUrl(data.problem_url)
      setPlatform(data.platform || '')
      if (data.fetched) {
        if (data.title) setTitle(data.title)
        if (data.description) setDescription(data.description)
        if (data.difficulty && ['easy', 'medium', 'hard'].includes(data.difficulty.toLowerCase())) {
          setDifficulty(data.difficulty.toLowerCase())
        }
        if (Array.isArray(data.constraints) && data.constraints.length > 0) {
          setConstraintsText(data.constraints.map(String).join('\n'))
        }
        const mergedTags = [
          ...(Array.isArray(data.tags) ? data.tags : []),
          ...(Array.isArray(data.company_tags) ? data.company_tags : []),
        ]
        if (mergedTags.length > 0) {
          setTagsText(Array.from(new Set(mergedTags)).join(', '))
        }
        if (Array.isArray(data.examples)) {
          setExamples(data.examples)
        }
        setFetchMessage(
          `Fetched "${data.title || 'problem'}" from ${data.platform.toUpperCase()}. Review and save below.`
        )
        setShowCatalog(false)
      } else {
        setError(
          `Detected ${data.platform}, but public statement could not be auto-extracted. Please paste the description manually.`
        )
      }
    } catch (err: any) {
      setError(err.message || 'Failed to fetch problem URL')
    } finally {
      setFetchingUrl(false)
    }
  }

  async function handleFetchUrl(e?: React.FormEvent | React.MouseEvent) {
    e?.preventDefault()
    await ingestUrlString(importUrl)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)

    const constraints = constraintsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
    const tags = tagsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)

    try {
      const data = await post<Problem>('/api/v1/problems', {
        title: title.trim(),
        platform: platform.trim().toLowerCase() || null,
        problem_url: problemUrl.trim() || importUrl.trim() || null,
        description: description.trim(),
        difficulty,
        constraints,
        examples,
        tags,
      })
      router.push(`/problems/${data.id}`)
    } catch (err: any) {
      setError(err.message || 'Failed to create problem')
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="max-w-4xl mx-auto px-6 py-8">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Import Problem</h1>
            <p className="text-sm text-gray-600 mt-1">
              Connect via API to <strong>LeetCode</strong>, <strong>Codeforces</strong>, <strong>CodeChef</strong>, or <strong>GeeksforGeeks</strong> — or browse live platform questions below.
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowCatalog((v) => !v)}
              className="border-blue-300 text-blue-700 bg-white hover:bg-blue-50"
            >
              {showCatalog ? 'Hide Question Browser' : 'Browse Live Questions'}
            </Button>
            <Button variant="outline" href="/problems">
              Cancel
            </Button>
          </div>
        </div>

        {/* One-Click 4-Platform URL Import */}
        <div className="bg-blue-50/70 p-5 rounded-lg border border-blue-200 mb-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <label className="text-sm font-semibold text-blue-900">
              Quick Import from Platform URL
            </label>
            <div className="flex gap-1.5 text-[11px] font-semibold">
              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900">LeetCode</span>
              <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-900">Codeforces</span>
              <span className="px-2 py-0.5 rounded bg-orange-100 text-orange-900">CodeChef</span>
              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900">GFG</span>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="url"
              name="import_url"
              value={importUrl}
              onChange={(e) => setImportUrl(e.target.value)}
              placeholder="Paste LeetCode, Codeforces, CodeChef, or GeeksforGeeks problem URL..."
              className="flex-1 px-3 py-2 bg-white border border-blue-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm"
            />
            <Button
              type="button"
              variant="primary"
              onClick={handleFetchUrl}
              disabled={fetchingUrl || !importUrl.trim()}
            >
              {fetchingUrl ? 'Fetching via API...' : 'Fetch Problem'}
            </Button>
          </div>
          {fetchMessage && (
            <p className="mt-2 text-xs font-medium text-green-700">{fetchMessage}</p>
          )}
        </div>

        {/* Live 4-Platform Question Catalog Browser */}
        {showCatalog && (
          <div className="bg-white p-5 rounded-lg border border-gray-200 shadow-sm mb-6 space-y-4">
            <div className="flex flex-col md:flex-row justify-between md:items-center gap-3">
              <h2 className="text-base font-bold text-gray-900">
                Live Multi-Platform Question Explorer
              </h2>
              <div className="flex flex-wrap gap-2">
                {(['all', 'leetcode', 'codeforces', 'gfg', 'codechef'] as const).map((plat) => (
                  <button
                    key={plat}
                    type="button"
                    onClick={() => setCatalogPlatform(plat)}
                    className={`px-2.5 py-1 rounded text-xs font-semibold uppercase transition-colors ${
                      catalogPlatform === plat
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {plat}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    loadCatalog()
                  }
                }}
                placeholder="Search by title, topic tag (dp, graph, greedy), or company (Amazon, Google)..."
                className="flex-1 px-3 py-1.5 border border-gray-300 rounded-md text-sm outline-none focus:ring-2 focus:ring-blue-500"
              />
              <select
                value={catalogDiff}
                onChange={(e) => setCatalogDiff(e.target.value)}
                className="px-3 py-1.5 border border-gray-300 rounded-md text-sm outline-none"
              >
                <option value="all">All Difficulties</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
              <Button type="button" variant="outline" size="sm" onClick={loadCatalog}>
                Search
              </Button>
            </div>

            {loadingCatalog ? (
              <div className="flex justify-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              </div>
            ) : catalogItems.length === 0 ? (
              <p className="text-center text-sm text-gray-500 py-6">
                No matching questions found. Try broadening your filter.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-96 overflow-y-auto pr-1">
                {catalogItems.map((item, idx) => (
                  <div
                    key={`${item.platform}-${item.problem_identifier}-${idx}`}
                    className="p-3.5 rounded-lg border border-gray-200 hover:border-blue-300 bg-gray-50/70 flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-blue-100 text-blue-900">
                          {item.platform}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {item.rating && (
                            <span className="text-[11px] text-gray-600 font-mono">
                              ★ {item.rating}
                            </span>
                          )}
                          <span
                            className={`text-[11px] px-2 py-0.5 rounded font-semibold capitalize ${
                              item.difficulty === 'easy'
                                ? 'bg-green-100 text-green-700'
                                : item.difficulty === 'medium'
                                ? 'bg-yellow-100 text-yellow-700'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {item.difficulty}
                          </span>
                        </div>
                      </div>
                      <p className="text-sm font-semibold text-gray-900 line-clamp-1">
                        {item.title}
                      </p>
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {item.company_tags?.slice(0, 3).map((ct, ci) => (
                          <span
                            key={`c-${ci}`}
                            className="text-[10px] px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-medium"
                          >
                            {ct}
                          </span>
                        ))}
                        {item.tags?.slice(0, 3).map((t, ti) => (
                          <span
                            key={`t-${ti}`}
                            className="text-[10px] px-1.5 py-0.5 rounded bg-gray-200 text-gray-700"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex justify-end pt-1">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={fetchingUrl}
                        onClick={() => ingestUrlString(item.problem_url)}
                      >
                        Load Question
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Problem Details Form */}
        <form
          onSubmit={handleSubmit}
          className="bg-white p-6 rounded-lg shadow-sm border border-gray-200 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
              <input
                type="text"
                name="title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Two Sum"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Platform</label>
              <input
                type="text"
                name="platform"
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                placeholder="leetcode, codeforces, codechef, or gfg"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Difficulty</label>
              <select
                name="difficulty"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Problem Statement / Description
            </label>
            <textarea
              name="description"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={9}
              placeholder="Paste the full problem statement, input/output specification, and sample examples..."
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none font-mono text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Constraints <span className="text-xs text-gray-400">(one per line, optional)</span>
              </label>
              <textarea
                value={constraintsText}
                onChange={(e) => setConstraintsText(e.target.value)}
                rows={3}
                placeholder="2 <= nums.length <= 10^4&#10;-10^9 <= nums[i] <= 10^9"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Topic &amp; Company Tags <span className="text-xs text-gray-400">(comma-separated)</span>
              </label>
              <textarea
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                rows={3}
                placeholder="Array, Hash Table, Amazon, Google"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm"
              />
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}

          <Button type="submit" variant="primary" disabled={loading} className="w-full py-2.5">
            {loading ? 'Saving Problem...' : 'Save Problem & Open Workspace'}
          </Button>
        </form>
      </div>
    </div>
  )
}
