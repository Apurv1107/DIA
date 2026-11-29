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

export default function RegisterPage() {
  const { signUp, submitting } = useAuth()
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [formError, setFormError] = useState('')
  const [oauthBusy, setOauthBusy] = useState<string | null>(null)

  useEffect(() => {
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
    if (password.length < 6) {
      setFormError('Password must be at least 6 characters long.')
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
    try {
      const data = await get<{ auth_url: string }>(`/api/v1/oauth/${provider}/url?mode=login`)
      const width = 520
      const height = 640
      const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2))
      const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2))
      const popup = window.open(
        data.auth_url,
        `Sign up with ${provider}`,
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

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 px-4 py-8">
      <div className="w-full max-w-md p-6 bg-white rounded-xl shadow border border-gray-200">
        <div className="text-center mb-5">
          <Link href="/" className="text-sm text-blue-600 hover:underline">
            &larr; Back to DIA
          </Link>
          <h2 className="text-2xl font-bold mt-2 text-gray-900">Create DIA Account</h2>
          <p className="text-xs text-gray-500 mt-1">
            Sign up in one click with Google, GitHub, LinkedIn, or Codeforces
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 mb-5">
          {OAUTH_BUTTONS.map((btn) => (
            <button
              key={btn.key}
              type="button"
              disabled={Boolean(oauthBusy) || submitting}
              onClick={() => handleOAuthSignup(btn.key)}
              className={`px-3 py-2 rounded-md border text-xs font-semibold transition-colors disabled:opacity-60 ${btn.style}`}
            >
              {oauthBusy === btn.key ? 'Redirecting...' : `Sign up with ${btn.label}`}
            </button>
          ))}
        </div>

        <div className="relative my-4">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-gray-200"></div>
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-white px-2 text-gray-400">or register with email</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
            <input
              type="text"
              placeholder="Ada Lovelace"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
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
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Password <span className="text-xs text-gray-400">(min 6 characters)</span>
            </label>
            <input
              type="password"
              required
              minLength={6}
              maxLength={72}
              autoComplete="new-password"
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
            {submitting ? 'Creating account...' : 'Create account'}
          </Button>
        </form>
        <p className="mt-5 text-center text-sm text-gray-600">
          Already have an account?{' '}
          <Link href="/login" className="text-blue-600 hover:text-blue-500 font-medium">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  )
}
