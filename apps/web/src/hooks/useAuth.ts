'use client'

import { useEffect, useState, useCallback } from 'react'
import { getSupabase } from '@/lib/supabase'
import { User } from '@/types'

export function useAuth() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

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
    const supabase = getSupabase()
    if (!supabase) {
      const err = new Error('Supabase not configured')
      setError(err.message)
      return { error: err }
    }
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    })
    if (error) {
      setError(error.message)
    }
    return { error }
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    setError(null)
    const supabase = getSupabase()
    if (!supabase) {
      const err = new Error('Supabase not configured')
      setError(err.message)
      return { error: err }
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      setError(error.message)
    }
    return { error }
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
