'use client'

import { useEffect, useRef, useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { Button } from '@/components/Button'
import { MotionCard } from '@/components/MotionCard'
import { Navbar } from '@/components/Navbar'
import { get } from '@/lib/api'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, UserPlus } from 'lucide-react'

const OAUTH_BUTTONS = [
  {
    key: 'google',
    label: 'Google',
    style: 'border-[var(--dia-border)] bg-[var(--dia-sub)] text-[var(--dia-fg)] hover:border-[var(--dia-accent)]',
  },
  {
    key: 'github',
    label: 'GitHub',
    style: 'border-[var(--dia-border)] bg-[var(--dia-elevated)] text-[var(--dia-fg)] hover:border-[var(--dia-accent)]',
  },
  {
    key: 'codeforces',
    label: 'Codeforces',
    style: 'border-[var(--dia-secondary)]/45 bg-[var(--dia-sub)] text-[var(--dia-secondary)] hover:border-[var(--dia-secondary)] col-span-2',
  },
]

export default function RegisterPage() {
  const { user, loading: authLoading, signUp, refreshUser, submitting } = useAuth()
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [formError, setFormError] = useState('')
  const [oauthBusy, setOauthBusy] = useState<string | null>(null)
  const oauthCompletedRef = useRef(false)

  useEffect(() => {
    if (!authLoading && user) {
      router.replace('/dashboard')
    }
  }, [authLoading, user, router])

  useEffect(() => {
    const handleOAuthComplete = async (data: {
      type?: string
      token?: string | null
      refreshToken?: string | null
      error?: string | null
    }) => {
      if (data?.type !== 'DIA_OAUTH_POPUP_COMPLETE') return
      if (oauthCompletedRef.current) return
      oauthCompletedRef.current = true
      setOauthBusy(null)
      if (data.token) {
        localStorage.setItem('dia_token', data.token)
        if (data.refreshToken) {
          localStorage.setItem('dia_refresh_token', data.refreshToken)
        }
        await refreshUser()
        router.replace('/dashboard')
      } else if (data.error) {
        setFormError(data.error)
      }
    }

    const onPopupMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      void handleOAuthComplete(event.data || {})
    }
    window.addEventListener('message', onPopupMessage)

    let bc: BroadcastChannel | null = null
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel('dia_oauth_channel')
      bc.onmessage = (event) => {
        void handleOAuthComplete(event.data || {})
      }
    }

    return () => {
      window.removeEventListener('message', onPopupMessage)
      bc?.close()
    }
  }, [router, refreshUser])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setFormError('')
    if (password.length < 8) {
      setFormError('Password must be at least 8 characters long.')
      return
    }
    const { error: err } = await signUp(email, password, fullName || undefined)
    if (err) {
      setFormError(err.message || 'Create account failed')
    } else {
      router.push('/dashboard')
    }
  }

  async function handleOAuthSignup(provider: string) {
    setFormError('')
    setOauthBusy(provider)
    oauthCompletedRef.current = false
    try {
      const data = await get<{ auth_url: string }>(`/api/v1/oauth/${provider}/url?mode=login`)
      const width = 520
      const height = 640
      const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2))
      const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2))
      const popup = window.open(
        data.auth_url,
        'DIA_OAUTH_REGISTER_POPUP',
        `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
      )
      if (!popup) {
        window.location.href = data.auth_url
      } else {
        setOauthBusy(null)
      }
    } catch (err: any) {
      setFormError(err.message || `${provider} sign-up is currently unavailable.`)
      setOauthBusy(null)
    }
  }

  if (!authLoading && user) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <div className="flex-1 flex items-center justify-center py-24">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[var(--dia-accent)]" />
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <div className="flex-1 flex items-center justify-center px-4 py-8">
        <MotionCard className="w-full max-w-md p-6 rounded-2xl">
          <div className="text-center mb-5">
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-xs font-mono text-[var(--dia-accent)] hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to DIA</span>
            </Link>
            <h1 className="text-2xl font-bold mt-2 text-[var(--dia-fg)] inline-flex items-center justify-center gap-2 w-full">
              <UserPlus className="w-5 h-5 text-[var(--dia-accent)]" />
              <span>Create DIA Account</span>
            </h1>
            <p className="text-xs text-[var(--dia-muted)] mt-1">
              Sign up in one click with Google, GitHub, or Codeforces
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 mb-5">
            {OAUTH_BUTTONS.map((btn) => (
              <button
                key={btn.key}
                type="button"
                disabled={Boolean(oauthBusy) || submitting}
                onClick={() => handleOAuthSignup(btn.key)}
                className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors disabled:opacity-60 ${btn.style}`}
              >
                {oauthBusy === btn.key ? 'Redirecting...' : `Sign up with ${btn.label}`}
              </button>
            ))}
          </div>

          <div className="relative my-4">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[var(--dia-border-subtle)]" />
            </div>
            <div className="relative flex justify-center text-[11px] font-mono uppercase">
              <span className="bg-[var(--dia-surface-solid)] px-2 text-[var(--dia-muted)]">
                or register with email
              </span>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1">
                Full Name
              </label>
              <input
                type="text"
                placeholder="Ada Lovelace"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 border border-[var(--dia-border)] rounded-lg outline-none focus:border-[var(--dia-accent)] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1">
                Email
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 border border-[var(--dia-border)] rounded-lg outline-none focus:border-[var(--dia-accent)] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1">
                Password <span className="text-[11px] font-normal">(min 8 characters)</span>
              </label>
              <input
                type="password"
                required
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 border border-[var(--dia-border)] rounded-lg outline-none focus:border-[var(--dia-accent)] text-sm"
              />
            </div>

            {formError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/35 text-rose-400 text-xs leading-relaxed">
                {formError}
              </div>
            )}

            <Button type="submit" variant="primary" disabled={submitting} className="w-full">
              {submitting ? 'Creating account...' : 'Create account'}
            </Button>
          </form>

          <p className="mt-5 text-center text-sm text-[var(--dia-muted)]">
            Already have an account?{' '}
            <Link href="/login" className="text-[var(--dia-accent)] hover:underline font-medium">
              Sign in
            </Link>
          </p>
          <p className="mt-3 pt-3 border-t border-[var(--dia-border-subtle)] text-center text-[11px] font-mono text-[var(--dia-muted)]">
            By signing up you agree to our{' '}
            <Link href="/terms" className="hover:text-[var(--dia-fg)]">Terms</Link>
            {' · '}
            <Link href="/privacy" className="hover:text-[var(--dia-fg)]">Privacy</Link>
            {' · '}
            <Link href="/cookies" className="hover:text-[var(--dia-fg)]">Cookies</Link>
          </p>
        </MotionCard>
      </div>
    </div>
  )
}
