'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { getSupabase } from '@/lib/supabase'
import { User } from '@/types'

// Rate limiting configuration
const RATE_LIMIT_WINDOW = 60 * 1000 // 1 minute
const MAX_ATTEMPTS = 5 // Max attempts per window

interface RateLimitTracker {
  attempts: number[]
  isLimited: () => boolean
  recordAttempt: () => void
  getRemainingWait: () => number
}

function createRateLimiter(): RateLimitTracker {
  const attempts: number[] = []

  return {
    isLimited: () => {
      const now = Date.now()
      // Remove attempts older than the window
      while (attempts.length > 0 && attempts[0] < now - RATE_LIMIT_WINDOW) {
        attempts.shift()
      }
      return attempts.length >= MAX_ATTEMPTS
    },
    recordAttempt: () => {
      attempts.push(Date.now())
    },
    getRemainingWait: () => {
      if (attempts.length === 0) return 0
      const oldest = attempts[0]
      const elapsed = Date.now() - oldest
      return Math.max(0, RATE_LIMIT_WINDOW - elapsed)
    },
  }
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const rateLimiter = useRef<RateLimitTracker | null>(null)
  if (!rateLimiter.current) {
    rateLimiter.current = createRateLimiter()
  }

  useEffect(() => {
    const supabase = getSupabase()
    if (!supabase) {
      setLoading(false)
      setError('Supabase not configured')
      return
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ? { id: session.user.id, email: session.user.email ?? null, full_name: session.user.user_metadata?.full_name ?? null } : null)
      setLoading(false)
    })

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ? { id: session.user.id, email: session.user.email ?? null, full_name: session.user.user_metadata?.full_name ?? null } : null)
      setLoading(false)
    })

    return () => {
      authListener?.subscription.unsubscribe()
    }
  }, [])

  const signUp = useCallback(async (email: string, password: string, fullName?: string) => {
    setError(null)

    // Rate limiting check
    if (rateLimiter.current!.isLimited()) {
      const waitTime = Math.ceil(rateLimiter.current!.getRemainingWait() / 1000)
      const errMsg = `Too many signup attempts. Please wait ${waitTime} seconds before trying again.`
      setError(errMsg)
      return { error: new Error(errMsg) }
    }

    const supabase = getSupabase()
    if (!supabase) {
      const err = new Error('Supabase not configured')
      setError(err.message)
      return { error: err }
    }

    rateLimiter.current!.recordAttempt()

    try {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } },
      })
      if (error) {
        // Check if it's a rate limit error from Supabase
        if (error.message?.includes('rate limit') || error.message?.includes('too many')) {
          setError('Too many signup attempts. Please wait a moment before trying again.')
        } else {
          setError(error.message)
        }
      }
      return { error }
    } catch (err: any) {
      const errMsg = err.message || 'Signup failed'
      setError(errMsg)
      return { error: new Error(errMsg) }
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    setError(null)

    // Rate limiting check
    if (rateLimiter.current!.isLimited()) {
      const waitTime = Math.ceil(rateLimiter.current!.getRemainingWait() / 1000)
      const errMsg = `Too many signin attempts. Please wait ${waitTime} seconds before trying again.`
      setError(errMsg)
      return { error: new Error(errMsg) }
    }

    const supabase = getSupabase()
    if (!supabase) {
      const err = new Error('Supabase not configured')
      setError(err.message)
      return { error: err }
    }

    rateLimiter.current!.recordAttempt()

    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) {
        // Check if it's a rate limit error from Supabase
        if (error.message?.includes('rate limit') || error.message?.includes('too many')) {
          setError('Too many signin attempts. Please wait a moment before trying again.')
        } else {
          setError(error.message)
        }
      }
      return { error }
    } catch (err: any) {
      const errMsg = err.message || 'Sign in failed'
      setError(errMsg)
      return { error: new Error(errMsg) }
    }
  }, [])

  const signOut = useCallback(async () => {
    const supabase = getSupabase()
    if (!supabase) return
    await supabase.auth.signOut()
    setUser(null)
    setError(null)
  }, [])

  return { user, loading, error, signUp, signIn, signOut }
}
