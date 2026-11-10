'use client'

import { useEffect, useState, useCallback } from 'react'
import { apiRequest, post, get } from '@/lib/api'
import { User } from '@/types'

export function useAuth() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    // Check for existing token on load
    const token = localStorage.getItem('dia_token')
    if (token) {
      // Verify token with backend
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
          localStorage.removeItem('dia_token')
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
    try {
      const res = await post<{ access_token: string; user_id: string; email: string; full_name: string | null }>(
        '/api/v1/auth/register',
        { email, password, full_name: fullName },
      )
      localStorage.setItem('dia_token', res.access_token)
      setUser({
        id: res.user_id,
        email: res.email,
        full_name: res.full_name,
      })
      return { error: null }
    } catch (err: any) {
      const errMsg = err.message || 'Signup failed'
      setError(errMsg)
      return { error: new Error(errMsg) }
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    setError(null)
    try {
      const res = await post<{ access_token: string; user_id: string; email: string; full_name: string | null }>(
        '/api/v1/auth/login',
        { email, password },
      )
      localStorage.setItem('dia_token', res.access_token)
      setUser({
        id: res.user_id,
        email: res.email,
        full_name: res.full_name,
      })
      return { error: null }
    } catch (err: any) {
      const errMsg = err.message || 'Sign in failed'
      setError(errMsg)
      return { error: new Error(errMsg) }
    }
  }, [])

  const signOut = useCallback(async () => {
    localStorage.removeItem('dia_token')
    setUser(null)
    setError(null)
  }, [])

  return { user, loading, error, signUp, signIn, signOut }
}
