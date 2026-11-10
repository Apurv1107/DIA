'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { Button } from '@/components/Button'
import { getSupabase } from '@/lib/supabase'
import { useParams, useRouter } from 'next/navigation'

export default function ProblemDetailPage() {
  const params = useParams()
  const router = useRouter()
  const problemId = params.id as string
  const [problem, setProblem] = useState<any>(null)
  const [analyses, setAnalyses] = useState<any[]>([])
  const [solutions, setSolutions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const supabase = getSupabase()
    if (!supabase) {
      setLoading(false)
      return
    }

    loadProblem(supabase)

    async function loadProblem(sb: NonNullable<typeof supabase>) {
      const [pRes, aRes, sRes] = await Promise.all([
        sb.from('problems').select('*').eq('id', problemId).single(),
        sb.from('problem_analyses').select('*').eq('problem_id', problemId).order('created_at', { ascending: false }),
        sb.from('solutions').select('*').eq('problem_id', problemId).order('created_at', { ascending: false }),
      ])

      setProblem(pRes.data)
      setAnalyses(aRes.data || [])
      setSolutions(sRes.data || [])
      setLoading(false)
    }
  }, [problemId])

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    )
  }

  if (!problem) {
    return <div className="text-center py-20">Problem not found</div>
  }

  const latestAnalysis = analyses[0]
  const bruteForce = solutions.find((s: any) => s.approach_type === 'brute_force')
  const optimized = solutions.find((s: any) => s.approach_type === 'optimized')
  const optimal = solutions.find((s: any) => s.approach_type === 'optimal')

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="max-w-4xl mx-auto px-6 py-8">
        <div className="flex justify-between items-start mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">{problem.title}</h1>
            <div className="flex items-center gap-3 mt-2">
              {problem.platform && (
                <span className="px-2 py-1 bg-gray-100 text-gray-600 rounded text-xs">{problem.platform}</span>
              )}
              {problem.difficulty && (
                <span className={`px-2 py-1 rounded text-xs font-medium ${
                  problem.difficulty === 'easy' ? 'bg-green-100 text-green-700' :
                  problem.difficulty === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                  'bg-red-100 text-red-700'
                }`}>
                  {problem.difficulty}
                </span>
              )}
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => router.push('/problems')}>
              Back
            </Button>
            <Button
              variant="primary"
              onClick={() => router.push(`/problems/${problemId}/analyze`)}
            >
              Analyze with AI
            </Button>
          </div>
        </div>

        <div className="bg-white p-6 rounded-lg shadow border border-gray-200 mb-8">
          <h2 className="text-lg font-semibold mb-3">Problem Description</h2>
          <div className="prose prose-sm max-w-none text-gray-700 whitespace-pre-wrap">
            {problem.description}
          </div>
        </div>

        {latestAnalysis && (
          <div className="bg-white p-6 rounded-lg shadow border border-gray-200 mb-8">
            <h2 className="text-lg font-semibold mb-4">AI Analysis</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 bg-blue-50 rounded-lg border border-blue-100">
                <h3 className="text-sm font-semibold text-blue-900 mb-2">Primary Pattern</h3>
                <p className="text-blue-800">
                  {(latestAnalysis.analysis as any)?.primary_pattern || 'N/A'}
                </p>
              </div>
              <div className="p-4 bg-blue-50 rounded-lg border border-blue-100">
                <h3 className="text-sm font-semibold text-blue-900 mb-2">Provider</h3>
                <p className="text-blue-800">{latestAnalysis.provider}</p>
              </div>
            </div>
          </div>
        )}

        {solutions.length > 0 && (
          <div className="bg-white rounded-lg shadow border border-gray-200 overflow-hidden">
            <div className="p-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold">Solutions</h2>
            </div>
            <div className="p-4 space-y-4">
              {[bruteForce, optimized, optimal].filter(Boolean).map((sol: any) => (
                <div key={`${sol.approach_type}-${sol.language}`} className="p-4 rounded-lg border border-gray-100 bg-gray-50">
                  <div className="flex justify-between items-start mb-2">
                    <span className="font-medium">{sol.approach_type.replace('_', ' ')}</span>
                    <span className="text-xs bg-gray-200 text-gray-600 px-2 py-0.5 rounded">
                      {sol.language === 'cpp' ? 'C++' : 'Python'}
                    </span>
                  </div>
                  <div className="text-xs text-gray-500 mb-2">
                    Time: {sol.time_complexity} | Space: {sol.space_complexity}
                  </div>
                  <pre className="text-xs font-mono bg-white p-3 rounded overflow-x-auto text-gray-700 max-h-48 overflow-y-auto">
                    {sol.source_code}
                  </pre>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
