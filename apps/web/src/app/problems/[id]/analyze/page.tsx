'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useRef, useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { Button } from '@/components/Button'
import { post } from '@/lib/api'
import { useParams, useRouter } from 'next/navigation'

export default function AnalyzePage() {
  const params = useParams()
  const router = useRouter()
  const problemId = params.id as string

  const [result, setResult] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedLang, setSelectedLang] = useState<'python' | 'cpp'>('python')
  const initialStartedForId = useRef<string | null>(null)

  async function runAnalysis(forceRefresh = false) {
    setLoading(true)
    setError('')
    try {
      const query = forceRefresh ? '?force=true' : ''
      const data = await post(`/api/v1/problems/${problemId}/analyze-full${query}`, {})
      setResult(data)
    } catch (err: any) {
      setError(err.message || 'Analysis failed')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (initialStartedForId.current === problemId) return
    initialStartedForId.current = problemId
    const isForce =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('force') === 'true'
    runAnalysis(isForce)
  }, [problemId])

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navbar />
        <div className="flex items-center justify-center py-28 px-4">
          <div className="text-center max-w-md">
            <div className="animate-spin rounded-full h-14 w-14 border-b-4 border-blue-600 mx-auto mb-4"></div>
            <h2 className="text-lg font-semibold text-gray-900">
              Running 6-Agent DIA Intelligence Pipeline...
            </h2>
            <p className="text-sm text-gray-600 mt-1">
              Analyzing problem statement, detecting DSA patterns, generating Python &amp; C++ solutions, proving complexity, and building dry-run explanations.
            </p>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navbar />
        <div className="flex items-center justify-center py-24 px-4">
          <div className="text-center p-8 bg-white border border-red-200 rounded-lg shadow-sm max-w-lg">
            <h2 className="text-red-800 font-bold text-lg mb-2">Analysis Failed</h2>
            <p className="text-red-600 text-sm mb-6">{error}</p>
            <div className="flex justify-center gap-3">
              <Button variant="outline" href={`/problems/${problemId}`}>
                Back to Problem
              </Button>
              <Button variant="primary" onClick={() => runAnalysis(true)}>
                Retry Analysis
              </Button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!result) return null

  const {
    cached,
    analysis = {},
    pattern_detection = {},
    solutions = [],
    approaches = [],
    complexity = {},
    explanation = {},
    recommendations = {},
    provider,
    model,
  } = result

  // Support both serialized DB solutions and raw approaches
  const displaySolutions =
    Array.isArray(solutions) && solutions.length > 0
      ? solutions.filter((s: any) => s.language === selectedLang)
      : (approaches as any[]).map((a: any) => ({
          approach_type: a.approach_type,
          language: selectedLang,
          source_code: selectedLang === 'cpp' ? a.cpp_code : a.python_code,
          explanation: a.description,
          time_complexity: a.time_complexity,
          space_complexity: a.space_complexity,
        }))

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="max-w-5xl mx-auto px-6 py-8">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">DIA Analysis Results</h1>
            <div className="flex items-center gap-2 text-xs text-gray-500 mt-1">
              <span>
                Powered by <strong>{provider}</strong> ({model})
              </span>
              {cached && (
                <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-800 font-medium">
                  Cached (Instant)
                </span>
              )}
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => runAnalysis(true)}>
              Regenerate
            </Button>
            <Button variant="primary" onClick={() => router.push(`/problems/${problemId}`)}>
              Open Problem Workspace
            </Button>
          </div>
        </div>

        {/* Problem Analysis */}
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200 mb-6">
          <h2 className="text-lg font-semibold mb-4">Problem Analysis</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 bg-gray-50 rounded border border-gray-100">
              <h3 className="text-xs font-semibold text-gray-500 uppercase mb-2">Objective</h3>
              <p className="text-gray-700 text-sm">{analysis.objective}</p>
            </div>
            <div className="p-4 bg-gray-50 rounded border border-gray-100">
              <h3 className="text-xs font-semibold text-gray-500 uppercase mb-2">Assessed Difficulty</h3>
              <p className="text-gray-700 text-sm capitalize">{analysis.difficulty_assessment}</p>
            </div>
            <div className="p-4 bg-gray-50 rounded border border-gray-100 md:col-span-2">
              <h3 className="text-xs font-semibold text-gray-500 uppercase mb-2">Edge Cases</h3>
              <ul className="list-disc list-inside text-gray-700 text-sm space-y-1">
                {((analysis.edge_cases as string[]) || []).map((ec: string, i: number) => (
                  <li key={i}>{ec}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Pattern Detection */}
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200 mb-6">
          <h2 className="text-lg font-semibold mb-4">Pattern Detection</h2>
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <span className="bg-blue-100 text-blue-800 px-3 py-1 rounded-full font-semibold text-sm">
              Primary: {pattern_detection.primary_pattern}
            </span>
            {((pattern_detection.secondary_patterns as string[]) || []).map((p: string, i: number) => (
              <span key={i} className="bg-gray-100 text-gray-700 px-3 py-1 rounded-full text-sm">
                {p}
              </span>
            ))}
          </div>
          <p className="text-gray-700 text-sm mb-3">{pattern_detection.reasoning}</p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-gray-500">Algorithms:</span>
            {((pattern_detection.candidate_algorithms as string[]) || []).map((alg: string, i: number) => (
              <span key={i} className="bg-gray-100 text-gray-700 px-2 py-1 rounded text-xs">
                {alg}
              </span>
            ))}
          </div>
        </div>

        {/* Solutions */}
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200 mb-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-semibold">Generated Solutions</h2>
            <div className="flex gap-1 bg-gray-100 p-1 rounded-md">
              {(['python', 'cpp'] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setSelectedLang(lang)}
                  className={`px-3 py-1 rounded text-xs font-semibold ${
                    selectedLang === lang ? 'bg-blue-600 text-white' : 'text-gray-600'
                  }`}
                >
                  {lang === 'cpp' ? 'C++' : 'Python'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            {displaySolutions.map((sol: any, idx: number) => (
              <div
                key={`${sol.approach_type}-${sol.language}-${idx}`}
                className="p-4 rounded-lg border border-gray-200 bg-gray-50"
              >
                <div className="flex justify-between items-start mb-2">
                  <span className="font-semibold capitalize text-gray-900">
                    {String(sol.approach_type || '').replace(/_/g, ' ')}
                  </span>
                  <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded font-medium">
                    {selectedLang === 'cpp' ? 'C++' : 'Python'}
                  </span>
                </div>
                <div className="text-xs text-gray-600 mb-2">
                  Time: <strong>{sol.time_complexity}</strong> | Space:{' '}
                  <strong>{sol.space_complexity}</strong>
                </div>
                {sol.explanation && (
                  <p className="mb-3 text-sm text-gray-700">{sol.explanation}</p>
                )}
                <pre className="text-xs font-mono bg-gray-900 text-gray-100 p-4 rounded overflow-x-auto max-h-80 overflow-y-auto">
                  {sol.source_code}
                </pre>
              </div>
            ))}
          </div>
        </div>

        {/* Complexity */}
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200 mb-6">
          <h2 className="text-lg font-semibold mb-4">Complexity Analysis</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 bg-gray-50 rounded border border-gray-100">
              <h3 className="text-xs font-semibold text-gray-500 uppercase mb-2">Time Complexity</h3>
              <p className="text-gray-700 text-sm">{complexity.time_complexity}</p>
            </div>
            <div className="p-4 bg-gray-50 rounded border border-gray-100">
              <h3 className="text-xs font-semibold text-gray-500 uppercase mb-2">Space Complexity</h3>
              <p className="text-gray-700 text-sm">{complexity.space_complexity}</p>
            </div>
          </div>
        </div>

        {/* Explanation & Recommendations */}
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200 space-y-4">
          <h2 className="text-lg font-semibold">Step-by-Step Explanation &amp; Dry Run</h2>
          <div>
            <h3 className="text-sm font-semibold mb-1">Algorithm Intuition</h3>
            <p className="text-gray-700 text-sm">{explanation.algorithm_explanation}</p>
          </div>
          {explanation.dry_run && (
            <div>
              <h3 className="text-sm font-semibold mb-1">Dry Run</h3>
              <pre className="bg-gray-100 p-4 rounded text-xs text-gray-800 font-mono whitespace-pre-wrap">
                {explanation.dry_run}
              </pre>
            </div>
          )}
          {Array.isArray(explanation.real_world_applications) &&
            explanation.real_world_applications.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold mb-1">Real-World Engineering Applications</h3>
                <ul className="list-disc list-inside text-gray-700 text-sm space-y-1">
                  {explanation.real_world_applications.map((app: string, i: number) => (
                    <li key={i}>{app}</li>
                  ))}
                </ul>
              </div>
            )}
          {Array.isArray(recommendations.related_problems) &&
            recommendations.related_problems.length > 0 && (
              <div className="pt-3 border-t border-gray-100">
                <h3 className="text-sm font-semibold mb-1">Recommended Related Problems</h3>
                <div className="flex flex-wrap gap-2">
                  {recommendations.related_problems.map((rp: string, i: number) => (
                    <span
                      key={i}
                      className="px-2.5 py-1 bg-blue-50 text-blue-800 border border-blue-100 rounded text-xs font-medium"
                    >
                      {rp}
                    </span>
                  ))}
                </div>
              </div>
            )}
        </div>
      </div>
    </div>
  )
}
