'use client'

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { apiRequest, logoutSession, post } from '@/lib/api'
import { User } from '@/types'

const MAX_AUTH_ATTEMPTS = 5
const WINDOW_MS = 60_000
const attemptBuckets: Record<'signin' | 'signup', number[]> = {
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

interface AuthContextValue {
  user: User | null
  loading: boolean
  submitting: boolean
  error: string | null
  signUp: (email: string, password: string, fullName?: string) => Promise<{ error: Error | null }>
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>
  demoSignIn: () => Promise<{ error: Error | null }>
  signOut: () => Promise<void>
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refreshUser = useCallback(async () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('dia_token') : null
    if (!token) {
      setUser(null)
      setLoading(false)
      return
    }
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
          portfolio_public: data.portfolio_public,
          allow_cloud_compiler: data.allow_cloud_compiler,
          onboarding_completed_at: data.onboarding_completed_at,
          is_demo: data.is_demo,
        })
      } else if (res.status === 401 || res.status === 403) {
        localStorage.removeItem('dia_token')
        localStorage.removeItem('dia_refresh_token')
        setUser(null)
      }
    } catch {
      // Preserve transient offline state
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refreshUser()
  }, [refreshUser])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'dia_token' || e.key === null) {
        void refreshUser()
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [refreshUser])

  const signUp = useCallback(
    async (email: string, password: string, fullName?: string) => {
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
          refresh_token?: string | null
          user_id: string
          email: string
          full_name: string | null
        }>('/api/v1/auth/register', {
          email: email.trim(),
          password,
          full_name: fullName?.trim() || null,
        })
        localStorage.setItem('dia_token', res.access_token)
        if (res.refresh_token) localStorage.setItem('dia_refresh_token', res.refresh_token)
        setUser({ id: res.user_id, email: res.email, full_name: res.full_name, portfolio_public: true, allow_cloud_compiler: true })
        return { error: null }
      } catch (err: any) {
        const errMsg = err?.message || 'Account creation failed'
        setError(errMsg)
        return { error: new Error(errMsg) }
      } finally {
        setSubmitting(false)
      }
    },
    []
  )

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
        refresh_token?: string | null
        user_id: string
        email: string
        full_name: string | null
      }>('/api/v1/auth/login', {
        email: email.trim(),
        password,
      })
      localStorage.setItem('dia_token', res.access_token)
      if (res.refresh_token) localStorage.setItem('dia_refresh_token', res.refresh_token)
      setUser({ id: res.user_id, email: res.email, full_name: res.full_name })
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
      const res = await post<{
        access_token: string
        user_id: string
        email: string
        full_name: string | null
      }>('/api/v1/auth/demo-session', {})
      localStorage.setItem('dia_token', res.access_token)
      localStorage.removeItem('dia_refresh_token')
      setUser({
        id: res.user_id,
        email: res.email,
        full_name: res.full_name,
        is_demo: true,
        portfolio_public: false,
      })
      return { error: null }
    } catch (err: any) {
      const errMsg = err?.message || 'Demo sign in failed'
      setError(errMsg)
      return { error: new Error(errMsg) }
    } finally {
      setSubmitting(false)
    }
  }, [])

  const signOut = useCallback(async () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('dia_token') : null
    const refreshToken =
      typeof window !== 'undefined' ? localStorage.getItem('dia_refresh_token') : null
    if (token || refreshToken) {
      try {
        await logoutSession(refreshToken)
      } catch {
        // Ignore network errors on logout
      }
    }
    if (typeof window !== 'undefined') {
      localStorage.removeItem('dia_token')
      localStorage.removeItem('dia_refresh_token')
    }
    setUser(null)
    setError(null)
  }, [])

  return (
    <AuthContext.Provider
      value={{ user, loading, submitting, error, signUp, signIn, demoSignIn, signOut, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuthContext(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuthContext must be used inside <AuthProvider>')
  }
  return ctx
}
