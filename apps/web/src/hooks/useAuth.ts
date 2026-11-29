'use client'

import { useEffect, useState, useCallback } from 'react'
import { apiRequest, post } from '@/lib/api'
import { User } from '@/types'

const MAX_AUTH_ATTEMPTS = 5
const WINDOW_MS = 60_000
const attemptBuckets: Record<string, number[]> = {
  signin: [],
  signup: [],
}

function checkRateLimit(bucket: 'signin' | 'signup'): string | null {
  const now = Date.now()
  attemptBuckets[bucket] = attemptBuckets[bucket].filter((ts) => now - ts < WINDOW_MS)
  if (attemptBuckets[bucket].length >= MAX_AUTH_ATTEMPTS) {
    const oldest = attemptBuckets[bucket][0]
    const waitSec = Math.max(1, Math.ceil((WINDOW_MS - (now - oldest)) / 1000))
    return `Too many attempts. Please wait ${waitSec}s before trying again.`
  }
  attemptBuckets[bucket].push(now)
  return null
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const token = localStorage.getItem('dia_token')
    if (token) {
      const checkAuth = async () => {
        try {
          const res = await apiRequest('/api/v1/auth/me', {
            headers: { Authorization: `Bearer ${token}` },
          })
          if (res.ok) {
            const data = await res.json()
            setUser({
              id: data.id,
              email: data.email,
              full_name: data.full_name,
            })
          } else {
            localStorage.removeItem('dia_token')
          }
        } catch {
          // Keep token if transient network issue, or clear on invalid state
        } finally {
          setLoading(false)
        }
      }
      checkAuth()
    } else {
      setLoading(false)
    }
  }, [])

  const signUp = useCallback(async (email: string, password: string, fullName?: string) => {
    setError(null)
    const rateErr = checkRateLimit('signup')
    if (rateErr) {
      setError(rateErr)
      return { error: new Error(rateErr) }
    }

    setSubmitting(true)
    try {
      const res = await post<{
        access_token: string
        user_id: string
        email: string
        full_name: string | null
      }>('/api/v1/auth/register', {
        email: email.trim(),
        password,
        full_name: fullName?.trim() || null,
      })
      localStorage.setItem('dia_token', res.access_token)
      setUser({
        id: res.user_id,
        email: res.email,
        full_name: res.full_name,
      })
      return { error: null }
    } catch (err: any) {
      const errMsg = err?.message || 'Account creation failed'
      setError(errMsg)
      return { error: new Error(errMsg) }
    } finally {
      setSubmitting(false)
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    setError(null)
    const rateErr = checkRateLimit('signin')
    if (rateErr) {
      setError(rateErr)
      return { error: new Error(rateErr) }
    }

    setSubmitting(true)
    try {
      const res = await post<{
        access_token: string
        user_id: string
        email: string
        full_name: string | null
      }>('/api/v1/auth/login', {
        email: email.trim(),
        password,
      })
      localStorage.setItem('dia_token', res.access_token)
      setUser({
        id: res.user_id,
        email: res.email,
        full_name: res.full_name,
      })
      return { error: null }
    } catch (err: any) {
      const errMsg = err?.message || 'Sign in failed'
      setError(errMsg)
      return { error: new Error(errMsg) }
    } finally {
      setSubmitting(false)
    }
  }, [])

  const demoSignIn = useCallback(async () => {
    setError(null)
    setSubmitting(true)
    try {
      const demoEmail = 'demo@example.com'
      const demoPass = 'password123'
      try {
        const res = await post<{
          access_token: string
          user_id: string
          email: string
          full_name: string | null
        }>('/api/v1/auth/login', { email: demoEmail, password: demoPass })
        localStorage.setItem('dia_token', res.access_token)
        setUser({ id: res.user_id, email: res.email, full_name: res.full_name })
        return { error: null }
      } catch {
        // Auto-provision demo account if not yet created in DB
        const reg = await post<{
          access_token: string
          user_id: string
          email: string
          full_name: string | null
        }>('/api/v1/auth/register', {
          email: demoEmail,
          password: demoPass,
          full_name: 'Demo User',
        })
        localStorage.setItem('dia_token', reg.access_token)
        setUser({ id: reg.user_id, email: reg.email, full_name: reg.full_name })
        return { error: null }
      }
    } catch (err: any) {
      const errMsg = err?.message || 'Demo sign in failed'
      setError(errMsg)
      return { error: new Error(errMsg) }
    } finally {
      setSubmitting(false)
    }
  }, [])

  const signOut = useCallback(async () => {
    localStorage.removeItem('dia_token')
    setUser(null)
    setError(null)
  }, [])

  return { user, loading, submitting, error, signUp, signIn, demoSignIn, signOut }
}
