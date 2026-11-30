'use client'

export const dynamic = 'force-dynamic'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { MotionCard } from '@/components/MotionCard'

export default function OAuthCallbackPage() {
  const router = useRouter()

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search)
    const rawHash = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : ''
    const hashParams = new URLSearchParams(rawHash)

    // Prefer fragment (#token=...) so bearer tokens never appear in server access logs or Referer headers
    const token = hashParams.get('token') || searchParams.get('token')
    const oauthConnected = hashParams.get('oauth_connected') || searchParams.get('oauth_connected')
    const autoVerified = hashParams.get('auto_verified') || searchParams.get('auto_verified')
    const err = hashParams.get('oauth_error') || searchParams.get('oauth_error')

    // Clean sensitive fragment from address bar immediately
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
    }

    if (window.opener && window.opener !== window) {
      window.opener.postMessage(
        {
          type: 'DIA_OAUTH_POPUP_COMPLETE',
          token,
          oauthConnected,
          autoVerified: Number(autoVerified || '0'),
          error: err,
        },
        window.location.origin
      )
      window.close()
      return
    }

    if (token) {
      localStorage.setItem('dia_token', token)
      router.replace('/dashboard')
    } else if (oauthConnected) {
      router.replace(
        `/platforms?oauth_connected=${encodeURIComponent(oauthConnected)}&auto_verified=${encodeURIComponent(autoVerified || '0')}`
      )
    } else if (err) {
      router.replace(`/login?oauth_error=${encodeURIComponent(err)}`)
    } else {
      router.replace('/login')
    }
  }, [router])

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <MotionCard className="rounded-2xl p-8 text-center space-y-3">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[var(--dia-accent)] mx-auto" />
        <p className="text-sm font-medium text-[var(--dia-fg)]">Completing authentication...</p>
      </MotionCard>
    </div>
  )
}
