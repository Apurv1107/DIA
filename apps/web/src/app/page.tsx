'use client'

import { useAuth } from '@/hooks/useAuth'
import { Button } from '@/components/Button'
import Link from 'next/link'
import { useEffect, useState } from 'react'

export default function Home() {
  const { user, signIn, signUp, loading, error } = useAuth()
  const [authError, setAuthError] = useState<string | null>(null)

  const handleSignIn = async () => {
    setAuthError(null)
    const { error: err } = await signIn('demo@example.com', 'password123')
    if (err) {
      setAuthError(err.message || 'Sign in failed')
    }
  }

  const handleSignUp = async () => {
    setAuthError(null)
    const { error: err } = await signUp('demo@example.com', 'password123', 'Demo User')
    if (err) {
      setAuthError(err.message || 'Sign up failed')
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
      <div className="min-h-screen flex flex-col items-center justify-center bg-blue-50">
        <div className="max-w-md w-full px-6 py-8">
          <div className="text-center mb-8">
            <h1 className="text-4xl font-bold text-blue-900 mb-2">DIA</h1>
            <p className="text-gray-600">DSA Intelligence Agent</p>
          </div>

          {authError && (
            <div className="mb-4 p-3 bg-red-50 text-red-700 rounded border border-red-100 text-sm">
              {authError}
            </div>
          )}

          <div className="space-y-3">
            <Button variant="primary" onClick={handleSignIn} className="w-full">
              Sign in
            </Button>
            <Button variant="outline" onClick={handleSignUp} className="w-full">
              Create account
            </Button>
          </div>

          <p className="mt-6 text-center text-sm text-gray-500">
            Use demo@example.com / password123 to explore
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen">
      <nav className="bg-blue-900 text-white px-6 py-4">
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <Link href="/" className="text-2xl font-bold">DIA</Link>
          <div className="space-x-4">
            <Link href="/dashboard" className="hover:text-blue-200">
              Dashboard
            </Link>
            <Link href="/problems" className="hover:text-blue-200">
              Problems
            </Link>
            <Button variant="ghost" onClick={async () => {
              const { error } = await signIn('demo@example.com', 'password123')
              if (error) console.error(error)
            }}>
              Sign Out
            </Button>
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-6 py-8">
        <h1 className="text-3xl font-bold mb-6">Welcome back, {user.full_name || user.email}</h1>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white p-6 rounded-lg shadow border border-gray-200">
            <h3 className="text-lg font-semibold mb-2">Get Started</h3>
            <p className="text-gray-600 mb-4">Import a DSA problem to begin analysis.</p>
            <Button variant="primary" href="/problems/new">
              Import Problem
            </Button>
          </div>
          <div className="bg-white p-6 rounded-lg shadow border border-gray-200">
            <h3 className="text-lg font-semibold mb-2">Explore Problems</h3>
            <p className="text-gray-600 mb-4">Browse your imported problems and analyses.</p>
            <Button variant="primary" href="/problems">
              View Problems
            </Button>
          </div>
          <div className="bg-white p-6 rounded-lg shadow border border-gray-200">
            <h3 className="text-lg font-semibold mb-2">Track Progress</h3>
            <p className="text-gray-600 mb-4">Monitor your DSA learning journey.</p>
            <Button variant="primary" href="/dashboard">
              View Dashboard
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
