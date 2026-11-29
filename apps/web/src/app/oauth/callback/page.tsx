'use client'

export const dynamic = 'force-dynamic'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

export default function OAuthCallbackPage() {
  const router = useRouter()

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const token = params.get('token')
    const oauthConnected = params.get('oauth_connected')
    const autoVerified = params.get('auto_verified')
    const err = params.get('oauth_error')

    // If opened inside a centered OAuth popup window, notify opener and close cleanly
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
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="text-center space-y-3">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mx-auto"></div>
        <p className="text-sm font-medium text-gray-700">Completing authentication...</p>
      </div>
    </div>
  )
}
