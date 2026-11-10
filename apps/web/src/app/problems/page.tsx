'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { Button } from '@/components/Button'
import { getSupabase } from '@/lib/supabase'
import { Problem } from '@/types'

export default function ProblemsPage() {
  const [problems, setProblems] = useState<Problem[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const supabase = getSupabase()
    if (!supabase) {
      setLoading(false)
      return
    }

    loadProblems(supabase)

    async function loadProblems(sb: NonNullable<typeof supabase>) {
      const { data } = await sb
        .from('problems')
        .select('*')
        .order('created_at', { ascending: false })

      setProblems(data || [])
      setLoading(false)
    }
  }, [])

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Problem Explorer</h1>
          <Button variant="primary" asChild>
            <a href="/problems/new">Import Problem</a>
          </Button>
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          </div>
        ) : problems.length === 0 ? (
          <div className="text-center py-20">
            <h3 className="text-gray-500 text-lg">No problems yet</h3>
            <Button variant="primary">
              <a href="/problems/new" className="text-white">
                Import your first problem
              </a>
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50">
                  <th className="px-4 py-3 text-sm font-semibold text-gray-600">Title</th>
                  <th className="px-4 py-3 text-sm font-semibold text-gray-600">Platform</th>
                  <th className="px-4 py-3 text-sm font-semibold text-gray-600">Difficulty</th>
                  <th className="px-4 py-3 text-sm font-semibold text-gray-600">Created</th>
                  <th className="px-4 py-3 text-sm font-semibold text-gray-600">Actions</th>
                </tr>
              </thead>
              <tbody>
                {problems.map((p) => (
                  <tr key={p.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <a href={`/problems/${p.id}`} className="font-medium text-blue-600 hover:underline">
                        {p.title}
                      </a>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">{p.platform || '—'}</td>
                    <td className="px-4 py-3 text-sm text-gray-600">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                        p.difficulty === 'easy' ? 'bg-green-100 text-green-700' :
                        p.difficulty === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                        p.difficulty === 'hard' ? 'bg-red-100 text-red-700' :
                        'bg-gray-100 text-gray-600'
                      }`}>
                        {p.difficulty || '—'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">
                      {new Date(p.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3">
                      <Button
                        variant="outline"
                        size="sm"
                        asChild
                        className="mr-2"
                      >
                        <a href={`/problems/${p.id}`}>View</a>
                      </Button>
                      <Button variant="ghost" size="sm">
                        Analyze
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
