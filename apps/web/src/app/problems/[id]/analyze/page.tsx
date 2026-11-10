'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { Button } from '@/components/Button'
import { post } from '@/lib/api'
import { useParams, useRouter } from 'next/navigation'

export default function AnalyzePage() {
  const params = useParams()
  const router = useRouter()
  const problemId = params.id as string
  const [result, setResult] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function runAnalysis() {
    setLoading(true)
    setError('')
    try {
      const data = await post(`/api/v1/problems/${problemId}/analyze-full`, {})
      setResult(data)
    } catch (err: any) {
      setError(err.message || 'Analysis failed')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    runAnalysis()
  }, [problemId])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Running AI analysis pipeline...</p>
          <p className="text-xs text-gray-400 mt-2">This may take 30-60 seconds</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center p-8 bg-red-50 border border-red-200 rounded-lg">
          <h2 className="text-red-800 font-bold mb-2">Analysis Failed</h2>
          <p className="text-red-600 mb-4">{error}</p>
          <Button variant="primary" onClick={() => router.push(`/problems/${problemId}`)}>
            Back to Problem
          </Button>
        </div>
      </div>
    )
  }

  if (!result) return null

  const { analysis, pattern_detection, solutions, complexity, explanation, recommendations, provider, model } = result

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="max-w-5xl mx-auto px-6 py-8">
        <div className="flex justify-between items-start mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Analysis Results</h1>
          <Button variant="outline" onClick={() => router.push(`/problems/${problemId}`)}>
            Back to Problem
          </Button>
        </div>

        <div className="text-sm text-gray-500 mb-6">
          Powered by {provider} ({model})
        </div>

        {/* Problem Analysis */}
        <div className="bg-white p-6 rounded-lg shadow border border-gray-200 mb-6">
          <h2 className="text-lg font-semibold mb-4">Problem Analysis</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 bg-gray-50 rounded border border-gray-100">
              <h3 className="text-xs font-semibold text-gray-500 uppercase mb-2">Objective</h3>
              <p className="text-gray-700 text-sm">{analysis.objective}</p>
            </div>
            <div className="p-4 bg-gray-50 rounded border border-gray-100">
              <h3 className="text-xs font-semibold text-gray-500 uppercase mb-2">Difficulty</h3>
              <p className="text-gray-700 text-sm">{analysis.difficulty_assessment}</p>
            </div>
            <div className="p-4 bg-gray-50 rounded border border-gray-100 col-span-2">
              <h3 className="text-xs font-semibold text-gray-500 uppercase mb-2">Edge Cases</h3>
              <ul className="list-disc list-inside text-gray-700 text-sm space-y-1">
                {(analysis.edge_cases as string[] || []).map((ec: string, i: number) => (
                  <li key={i}>{ec}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Pattern Detection */}
        <div className="bg-white p-6 rounded-lg shadow border border-gray-200 mb-6">
          <h2 className="text-lg font-semibold mb-4">Pattern Detection</h2>
          <div className="flex items-center gap-3 mb-4">
            <span className="bg-blue-100 text-blue-800 px-3 py-1 rounded-full font-semibold text-sm">
              Primary: {pattern_detection.primary_pattern}
            </span>
            {(pattern_detection.secondary_patterns as string[] || []).map((p: string, i: number) => (
              <span key={i} className="bg-gray-100 text-gray-700 px-3 py-1 rounded-full text-sm">
                {p}
              </span>
            ))}
          </div>
          <p className="text-gray-700 text-sm mb-2">{pattern_detection.reasoning}</p>
          <div className="flex gap-2">
            <h4 className="text-xs font-semibold text-gray-500">Algorithms:</h4>
            {(pattern_detection.candidate_algorithms as string[] || []).map((alg: string, i: number) => (
              <span key={i} className="bg-gray-100 text-gray-700 px-2 py-1 rounded text-xs">{alg}</span>
            ))}
          </div>
        </div>

        {/* Solutions */}
        <div className="bg-white p-6 rounded-lg shadow border border-gray-200 mb-6">
          <h2 className="text-lg font-semibold mb-4">Solutions</h2>
          <div className="space-y-4">
            {(solutions as any[]).map((sol: any) => (
              <div key={`${sol.approach_type}-${sol.language}`} className="p-4 rounded-lg border border-gray-100 bg-gray-50">
                <div className="flex justify-between items-start mb-2">
                  <span className="font-medium">{sol.approach_type.replace('_', ' ')}</span>
                  <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded">
                    {sol.language === 'cpp' ? 'C++' : 'Python'}
                  </span>
                </div>
                <div className="text-xs text-gray-500 mb-2">
                  Time: {sol.time_complexity} | Space: {sol.space_complexity}
                </div>
                <pre className="text-xs font-mono bg-white p-3 rounded overflow-x-auto text-gray-700 max-h-48 overflow-y-auto">
                  {sol.source_code}
                </pre>
                {sol.explanation && (
                  <p className="mt-2 text-sm text-gray-600">{sol.explanation}</p>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Complexity */}
        <div className="bg-white p-6 rounded-lg shadow border border-gray-200 mb-6">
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

        {/* Explanation */}
        <div className="bg-white p-6 rounded-lg shadow border border-gray-200 mb-6">
          <h2 className="text-lg font-semibold mb-4">Step-by-Step Explanation</h2>
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold mb-2">Algorithm</h3>
              <p className="text-gray-700 text-sm">{explanation.algorithm_explanation}</p>
            </div>
            <div>
              <h3 className="text-sm font-semibold mb-2">Dry Run</h3>
              <pre className="bg-gray-100 p-4 rounded text-sm text-gray-700 font-mono">
                {explanation.dry_run}
              </pre>
            </div>
            <div>
              <h3 className="text-sm font-semibold mb-2">Real-World Applications</h3>
              <ul className="list-disc list-inside text-gray-700 text-sm space-y-1">
                {(explanation.real_world_applications as string[] || []).map((app: string, i: number) => (
                  <li key={i}>{app}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
