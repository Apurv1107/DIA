'use client'

import { useAuth } from '@/hooks/useAuth'
import { Button } from '@/components/Button'
import { Navbar } from '@/components/Navbar'
import { useRouter } from 'next/navigation'

export default function Home() {
  const { user, demoSignIn, loading, submitting, error: authError } = useAuth()
  const router = useRouter()

  const handleInstantDemo = async () => {
    const { error } = await demoSignIn()
    if (!error) {
      router.push('/dashboard')
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-b from-blue-50 to-white px-4">
        <div className="max-w-lg w-full bg-white p-8 rounded-xl shadow-sm border border-gray-200">
          <div className="text-center mb-8">
            <span className="inline-block px-3 py-1 rounded-full bg-blue-100 text-blue-800 text-xs font-semibold mb-3">
              AI-Powered DSA Mastery
            </span>
            <h1 className="text-4xl font-bold text-blue-900 mb-2">DIA</h1>
            <p className="text-gray-600">
              DSA Intelligence Agent — Pattern detection, progressive hints, multi-approach Python &amp; C++ solutions, dry runs, and spaced-repetition tracking.
            </p>
          </div>

          {authError && (
            <div className="mb-4 p-3 bg-red-50 text-red-700 rounded border border-red-200 text-sm">
              {authError}
            </div>
          )}

          <div className="space-y-3">
            <Button variant="primary" href="/login" className="w-full">
              Sign in
            </Button>
            <Button variant="outline" href="/register" className="w-full">
              Create account
            </Button>
            <div className="relative py-2">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-gray-200"></div>
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-white px-2 text-gray-400">or explore immediately</span>
              </div>
            </div>
            <Button
              variant="ghost"
              onClick={handleInstantDemo}
              disabled={submitting}
              className="w-full border border-blue-200 text-blue-700 hover:bg-blue-50"
            >
              {submitting ? 'Launching Demo Workspace...' : 'Try Instant Demo Account'}
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />

      <div className="max-w-7xl mx-auto px-6 py-10">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          Welcome back, {user.full_name || user.email}
        </h1>
        <p className="text-gray-600 mb-8">
          Import a competitive programming problem, unlock progressive hints, or review your scheduled revisions.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
            <h3 className="text-lg font-semibold mb-2">Import a Problem</h3>
            <p className="text-gray-600 text-sm mb-4">
              Fetch directly from a LeetCode or CodeChef URL, or paste any custom problem statement.
            </p>
            <Button variant="primary" href="/problems/new">
              Import Problem
            </Button>
          </div>
          <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
            <h3 className="text-lg font-semibold mb-2">Explore &amp; Analyze</h3>
            <p className="text-gray-600 text-sm mb-4">
              Run the 6-agent AI pipeline for pattern detection, Python/C++ code, and dry-run walkthroughs.
            </p>
            <Button variant="primary" href="/problems">
              View Problems
            </Button>
          </div>
          <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
            <h3 className="text-lg font-semibold mb-2">Spaced Revisions</h3>
            <p className="text-gray-600 text-sm mb-4">
              Stay sharp with confidence-based revision scheduling and independent solve analytics.
            </p>
            <div className="flex gap-2">
              <Button variant="primary" href="/revisions">
                Revisions
              </Button>
              <Button variant="outline" href="/analytics">
                Analytics
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
