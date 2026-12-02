'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/hooks/useAuth'
import { MotionCard } from '@/components/MotionCard'

export default function OAuthCallbackPage() {
  const router = useRouter()
  const { refreshUser } = useAuth()
  const handledRef = useRef(false)

  useEffect(() => {
    if (handledRef.current) return
    handledRef.current = true

    const searchParams = new URLSearchParams(window.location.search)
    const rawHash = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : ''
    const hashParams = new URLSearchParams(rawHash)

    // Prefer fragment (#token=...) so bearer tokens never appear in server access logs or Referer headers
    const token = hashParams.get('token') || searchParams.get('token')
    const refreshToken = hashParams.get('refresh_token') || searchParams.get('refresh_token')
    const oauthConnected = hashParams.get('oauth_connected') || searchParams.get('oauth_connected')
    const autoVerified = hashParams.get('auto_verified') || searchParams.get('auto_verified')
    const err = hashParams.get('oauth_error') || searchParams.get('oauth_error')
    const mode = hashParams.get('mode') || searchParams.get('mode') || (oauthConnected ? 'connect' : 'login')

    // Clean sensitive fragment from address bar immediately
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
    }

    // Persist token immediately so even if COOP severs window.opener, same-origin tabs can read it
    if (token) {
      localStorage.setItem('dia_token', token)
      if (refreshToken) {
        localStorage.setItem('dia_refresh_token', refreshToken)
      }
    }

    const payload = {
      type: 'DIA_OAUTH_POPUP_COMPLETE',
      token,
      refreshToken,
      oauthConnected,
      autoVerified: Number(autoVerified || '0'),
      error: err,
      mode,
    }

    async function redirectInCurrentWindow() {
      if (token) {
        localStorage.setItem('dia_token', token)
        if (refreshToken) {
          localStorage.setItem('dia_refresh_token', refreshToken)
        }
        await refreshUser()
        router.replace('/dashboard')
      } else if (oauthConnected) {
        router.replace(
          `/platforms?oauth_connected=${encodeURIComponent(oauthConnected)}&auto_verified=${encodeURIComponent(autoVerified || '0')}`
        )
      } else if (err) {
        const dest = mode === 'connect' ? '/platforms' : '/login'
        router.replace(`${dest}?oauth_error=${encodeURIComponent(err)}`)
      } else {
        router.replace('/login')
      }
    }

    const hasOpener = Boolean(window.opener && window.opener !== window)
    if (hasOpener) {
      try {
        window.opener.postMessage(payload, window.location.origin)
      } catch {
        // Ignore cross-origin opener failure
      }
    }

    // Always broadcast across same-origin tabs in case COOP cleared window.opener
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const bc = new BroadcastChannel('dia_oauth_channel')
        bc.postMessage(payload)
        bc.close()
      } catch {
        // Ignore BroadcastChannel unavailability
      }
    }

    const isPopup = hasOpener || window.name.startsWith('DIA_OAUTH_')
    if (isPopup) {
      window.close()
      // Fallback if browser blocks script window.close()
      const timer = setTimeout(() => {
        if (!window.closed) {
          void redirectInCurrentWindow()
        }
      }, 350)
      return () => clearTimeout(timer)
    }

    void redirectInCurrentWindow()
  }, [router, refreshUser])

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <MotionCard className="rounded-2xl p-8 text-center space-y-3">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[var(--dia-accent)] mx-auto" />
        <p className="text-sm font-medium text-[var(--dia-fg)]">Completing authentication...</p>
      </MotionCard>
    </div>
  )
}
