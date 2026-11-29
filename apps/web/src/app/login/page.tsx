'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { Button } from '@/components/Button'
import { get } from '@/lib/api'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

const OAUTH_BUTTONS = [
  { key: 'google', label: 'Google', style: 'border-gray-300 text-gray-800 hover:bg-gray-50' },
  { key: 'github', label: 'GitHub', style: 'border-gray-800 bg-gray-900 text-white hover:bg-gray-800' },
  { key: 'linkedin', label: 'LinkedIn', style: 'border-sky-600 bg-sky-600 text-white hover:bg-sky-700' },
  { key: 'codeforces', label: 'Codeforces', style: 'border-blue-300 text-blue-800 hover:bg-blue-50' },
]

export default function LoginPage() {
  const { signIn, demoSignIn, submitting } = useAuth()
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [formError, setFormError] = useState('')
  const [oauthBusy, setOauthBusy] = useState<string | null>(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const oauthErr = params.get('oauth_error')
    if (oauthErr) {
      setFormError(oauthErr)
    }

    const onPopupMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      if (event.data?.type === 'DIA_OAUTH_POPUP_COMPLETE') {
        setOauthBusy(null)
        if (event.data.token) {
          localStorage.setItem('dia_token', event.data.token)
          router.push('/dashboard')
        } else if (event.data.error) {
          setFormError(event.data.error)
        }
      }
    }
    window.addEventListener('message', onPopupMessage)
    return () => window.removeEventListener('message', onPopupMessage)
  }, [router])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setFormError('')
    const { error: err } = await signIn(email, password)
    if (err) {
      setFormError(err.message || 'Sign in failed')
    } else {
      router.push('/dashboard')
    }
  }

  async function handleDemo() {
    setFormError('')
    const { error: err } = await demoSignIn()
    if (err) {
      setFormError(err.message || 'Demo login failed')
    } else {
      router.push('/dashboard')
    }
  }

  async function handleOAuthLogin(provider: string) {
    setFormError('')
    setOauthBusy(provider)
    try {
      const data = await get<{ auth_url: string }>(`/api/v1/oauth/${provider}/url?mode=login`)
      const width = 520
      const height = 640
      const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2))
      const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2))
      const popup = window.open(
        data.auth_url,
        `Sign in with ${provider}`,
        `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
      )
      if (!popup) {
        window.location.href = data.auth_url
      } else {
        setOauthBusy(null)
      }
    } catch (err: any) {
      setFormError(err.message || `${provider} sign-in is currently unavailable.`)
      setOauthBusy(null)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 px-4 py-8">
      <div className="w-full max-w-md p-6 bg-white rounded-xl shadow border border-gray-200">
        <div className="text-center mb-5">
          <Link href="/" className="text-sm text-blue-600 hover:underline">
            &larr; Back to DIA
          </Link>
          <h2 className="text-2xl font-bold mt-2 text-gray-900">Sign in to DIA</h2>
          <p className="text-xs text-gray-500 mt-1">
            Continue with Google, GitHub, LinkedIn, Codeforces, or your email
          </p>
        </div>

        {/* 1-Click OAuth Sign-In Grid */}
        <div className="grid grid-cols-2 gap-2.5 mb-5">
          {OAUTH_BUTTONS.map((btn) => (
            <button
              key={btn.key}
              type="button"
              disabled={Boolean(oauthBusy) || submitting}
              onClick={() => handleOAuthLogin(btn.key)}
              className={`px-3 py-2 rounded-md border text-xs font-semibold transition-colors disabled:opacity-60 ${btn.style}`}
            >
              {oauthBusy === btn.key ? 'Redirecting...' : `Continue with ${btn.label}`}
            </button>
          ))}
        </div>

        <div className="relative my-4">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-gray-200"></div>
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-white px-2 text-gray-400">or sign in with email</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
            <input
              type="password"
              required
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>

          {formError && (
            <div className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs leading-relaxed">
              {formError}
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            disabled={submitting}
            className="w-full"
          >
            {submitting ? 'Signing in...' : 'Sign in'}
          </Button>
        </form>

        <div className="mt-3">
          <Button
            type="button"
            variant="outline"
            onClick={handleDemo}
            disabled={submitting}
            className="w-full"
          >
            Sign in with Demo Account
          </Button>
        </div>

        <p className="mt-5 text-center text-sm text-gray-600">
          Don&apos;t have an account?{' '}
          <Link href="/register" className="text-blue-600 hover:text-blue-500 font-medium">
            Create one
          </Link>
        </p>
      </div>
    </div>
  )
}
