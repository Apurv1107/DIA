'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { Button } from '@/components/Button'
import { get, post, del } from '@/lib/api'
import { useAuth } from '@/hooks/useAuth'
import { PlatformConnection } from '@/types'

interface SocialConnection {
  id: string
  provider: string
  handle: string
  is_verified: boolean
  profile_metadata: Record<string, any>
  verified_at: string | null
}

const PLATFORM_DEFS = [
  {
    key: 'leetcode',
    name: 'LeetCode',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-200',
    placeholder: 'Username (e.g., neetcode)',
    capabilities: 'Problem Import · Catalog Search · Profile Sync · Recent AC Verification',
    profileUrl: (h: string) => `https://leetcode.com/u/${h}/`,
  },
  {
    key: 'codeforces',
    name: 'Codeforces',
    badgeClass: 'bg-blue-100 text-blue-900 border-blue-200',
    placeholder: 'Handle (e.g., tourist)',
    capabilities: 'Official API Import · Live Rating & Rank · Full Submission AC Verification',
    profileUrl: (h: string) => `https://codeforces.com/profile/${h}`,
  },
  {
    key: 'codechef',
    name: 'CodeChef',
    badgeClass: 'bg-orange-100 text-orange-900 border-orange-200',
    placeholder: 'Username',
    capabilities: 'JSON API Import · Rating & Testcases · Solved Problem Sync',
    profileUrl: (h: string) => `https://www.codechef.com/users/${h}`,
  },
  {
    key: 'gfg',
    name: 'GeeksforGeeks',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-200',
    placeholder: 'Username',
    capabilities: 'Practice API Import · Company Tags (Amazon, Google) · Profile Sync',
    profileUrl: (h: string) => `https://www.geeksforgeeks.org/user/${h}/`,
  },
]

const SOCIAL_DEFS = [
  {
    key: 'google',
    label: 'Google',
    btnClass: 'bg-white text-gray-800 hover:bg-gray-50 border-gray-300',
  },
  {
    key: 'github',
    label: 'GitHub',
    btnClass: 'bg-gray-900 text-white hover:bg-gray-800 border-gray-800',
  },
  {
    key: 'linkedin',
    label: 'LinkedIn',
    btnClass: 'bg-sky-600 text-white hover:bg-sky-700 border-sky-600',
  },
  {
    key: 'codeforces',
    label: 'Codeforces',
    btnClass: 'bg-blue-600 text-white hover:bg-blue-700 border-blue-600',
  },
]

function openCenteredPopup(url: string, title: string) {
  const width = 520
  const height = 640
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2))
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2))
  return window.open(
    url,
    title,
    `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
  )
}

export default function PlatformsPage() {
  const { user } = useAuth()

  const [connections, setConnections] = useState<Record<string, PlatformConnection>>({})
  const [socials, setSocials] = useState<Record<string, SocialConnection>>({})
  const [handles, setHandles] = useState<Record<string, string>>({
    leetcode: '',
    codeforces: '',
    codechef: '',
    gfg: '',
  })
  const [loading, setLoading] = useState(true)
  const [busyPlatform, setBusyPlatform] = useState<string | null>(null)
  const [messages, setMessages] = useState<Record<string, { type: 'ok' | 'err'; text: string }>>({})
  const [hubBanner, setHubBanner] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(
    null
  )
  const [copiedPortfolio, setCopiedPortfolio] = useState(false)
  const [extensionInstalled, setExtensionInstalled] = useState(false)
  const [syncingExtension, setSyncingExtension] = useState(false)

  async function loadAll() {
    setLoading(true)
    try {
      const [codingList, socialList] = await Promise.all([
        get<PlatformConnection[]>('/api/v1/platforms/connections'),
        get<SocialConnection[]>('/api/v1/oauth/connections').catch(() => []),
      ])
      const map: Record<string, PlatformConnection> = {}
      const handleMap: Record<string, string> = {
        leetcode: '',
        codeforces: '',
        codechef: '',
        gfg: '',
      }
      for (const c of codingList || []) {
        map[c.platform] = c
        handleMap[c.platform] = c.handle
      }
      const sMap: Record<string, SocialConnection> = {}
      for (const s of socialList || []) {
        sMap[s.provider] = s
      }
      setConnections(map)
      setHandles(handleMap)
      setSocials(sMap)
    } catch {
      // Unauthenticated or empty
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAll()

    const params = new URLSearchParams(window.location.search)
    const oauthConn = params.get('oauth_connected')
    const autoCount = Number(params.get('auto_verified') || '0')
    const oauthErr = params.get('oauth_error')
    if (oauthConn) {
      setHubBanner({
        type: 'ok',
        text:
          autoCount > 0
            ? `✓ Connected ${oauthConn.toUpperCase()} and verified ${autoCount} linked coding profile(s)!`
            : `✓ Connected ${oauthConn.toUpperCase()}!`,
      })
    } else if (oauthErr) {
      setHubBanner({ type: 'err', text: oauthErr })
    }

    if (document.documentElement.dataset.diaCompanion === 'installed') {
      setExtensionInstalled(true)
    }
    const onCompanionReady = () => setExtensionInstalled(true)
    const onWindowMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return

      if (event.data?.type === 'DIA_PONG_COMPANION') {
        setExtensionInstalled(true)
      }

      if (event.data?.type === 'DIA_OAUTH_POPUP_COMPLETE') {
        setBusyPlatform(null)
        if (event.data.error) {
          setHubBanner({ type: 'err', text: event.data.error })
        } else if (event.data.oauthConnected) {
          const cnt = event.data.autoVerified || 0
          setHubBanner({
            type: 'ok',
            text:
              cnt > 0
                ? `✓ Connected ${String(event.data.oauthConnected).toUpperCase()} and verified ${cnt} coding profile(s)!`
                : `✓ Connected ${String(event.data.oauthConnected).toUpperCase()}!`,
          })
          loadAll()
        }
      }

      if (event.data?.type === 'DIA_ONE_CLICK_SYNC_RESULT') {
        setSyncingExtension(false)
        if (event.data.ok) {
          const synced: PlatformConnection[] = event.data.synced || []
          const names = synced.map((c) => `${c.platform.toUpperCase()} (@${c.handle})`).join(', ')
          setHubBanner({
            type: 'ok',
            text: `✓ Connected & Verified: ${names}`,
          })
          loadAll()
        } else {
          setHubBanner({
            type: 'err',
            text: event.data.error || 'No signed-in coding accounts detected.',
          })
        }
      }
    }

    window.addEventListener('dia-companion-ready', onCompanionReady)
    window.addEventListener('message', onWindowMessage)
    window.postMessage({ type: 'DIA_PING_COMPANION' }, window.location.origin)

    return () => {
      window.removeEventListener('dia-companion-ready', onCompanionReady)
      window.removeEventListener('message', onWindowMessage)
    }
  }, [])

  function handleOneClickBrowserSync() {
    setHubBanner(null)
    setSyncingExtension(true)
    window.postMessage({ type: 'DIA_ONE_CLICK_SYNC_REQUEST' }, window.location.origin)
  }

  async function handleConnectOAuth(provider: string) {
    setHubBanner(null)
    setBusyPlatform(`oauth-${provider}`)
    try {
      const res = await get<{ auth_url: string }>(`/api/v1/oauth/${provider}/url?mode=connect`)
      const popup = openCenteredPopup(res.auth_url, `Connect ${provider}`)
      if (!popup) {
        window.location.href = res.auth_url
      } else {
        setBusyPlatform(null)
      }
    } catch (err: any) {
      setHubBanner({
        type: 'info',
        text: err.message || `${provider} sign-in is currently unavailable.`,
      })
      setBusyPlatform(null)
    }
  }

  async function handleUnlinkSocial(provider: string) {
    setBusyPlatform(`unlink-social-${provider}`)
    try {
      await del(`/api/v1/oauth/connections/${provider}`)
      setSocials((prev) => {
        const next = { ...prev }
        delete next[provider]
        return next
      })
    } catch {
      // Ignore
    } finally {
      setBusyPlatform(null)
    }
  }

  async function handleConnect(platform: string) {
    const handle = (handles[platform] || '').trim()
    if (!handle) return
    setBusyPlatform(platform)
    setMessages((m) => ({ ...m, [platform]: undefined as any }))
    try {
      const saved = await post<PlatformConnection>('/api/v1/platforms/connections', {
        platform,
        handle,
      })
      setConnections((prev) => ({ ...prev, [platform]: saved }))
      setHandles((prev) => ({ ...prev, [platform]: saved.handle }))
      setMessages((m) => ({
        ...m,
        [platform]: {
          type: 'ok',
          text: `✓ Connected @${saved.handle}!`,
        },
      }))
    } catch (err: any) {
      setMessages((m) => ({
        ...m,
        [platform]: { type: 'err', text: err.message || 'Failed to connect handle' },
      }))
    } finally {
      setBusyPlatform(null)
    }
  }

  async function handleUnlink(platform: string) {
    setBusyPlatform(`${platform}-unlink`)
    setMessages((m) => ({ ...m, [platform]: undefined as any }))
    try {
      await del(`/api/v1/platforms/connections/${platform}`)
      setConnections((prev) => {
        const next = { ...prev }
        delete next[platform]
        return next
      })
      setHandles((prev) => ({ ...prev, [platform]: '' }))
    } catch (err: any) {
      setMessages((m) => ({
        ...m,
        [platform]: { type: 'err', text: err.message || 'Failed to unlink' },
      }))
    } finally {
      setBusyPlatform(null)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="max-w-6xl mx-auto px-6 py-8">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Connected Accounts</h1>
            <p className="text-sm text-gray-600 mt-1">
              Link your social and competitive programming accounts to sync ratings, questions, and solved progress.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            {user?.id && (
              <Button variant="outline" href={`/portfolio/${user.id}`}>
                View Public Recruiter Portfolio
              </Button>
            )}
            <Button variant="primary" href="/problems/new">
              Import or Browse Questions
            </Button>
          </div>
        </div>

        {/* Clean Production Social & 1-Click Account Bar (Zero internal paths or dev info) */}
        <div
          data-testid="one-click-connect-hub"
          className="mb-6 bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-3"
        >
          <div className="flex flex-col md:flex-row justify-between md:items-center gap-4">
            <div>
              <h2 className="text-base font-bold text-gray-900">Social &amp; Single Sign-On</h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Connect Google, GitHub, LinkedIn, or Codeforces to verify your identity automatically.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {extensionInstalled && (
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  disabled={syncingExtension}
                  onClick={handleOneClickBrowserSync}
                  className="bg-indigo-600 hover:bg-indigo-700"
                >
                  {syncingExtension ? 'Syncing...' : '⚡ Sync Browser Accounts'}
                </Button>
              )}

              {SOCIAL_DEFS.map((s) => {
                const linkedSocial = socials[s.key]
                const isCfOauth =
                  s.key === 'codeforces' &&
                  connections.codeforces?.is_verified &&
                  connections.codeforces?.profile_metadata?.verified_via?.includes('OAuth')

                if (linkedSocial || isCfOauth) {
                  const labelHandle = linkedSocial
                    ? linkedSocial.handle
                    : connections.codeforces?.handle
                  return (
                    <div
                      key={s.key}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-emerald-50 border border-emerald-300 text-xs font-semibold text-emerald-900"
                    >
                      <span>
                        ✓ {s.label}: <strong>{labelHandle}</strong>
                      </span>
                      {linkedSocial && (
                        <button
                          type="button"
                          disabled={busyPlatform === `unlink-social-${s.key}`}
                          onClick={() => handleUnlinkSocial(s.key)}
                          className="text-emerald-700 hover:text-red-600 ml-1 font-bold"
                          title="Disconnect"
                        >
                          &times;
                        </button>
                      )}
                    </div>
                  )
                }

                return (
                  <button
                    key={s.key}
                    type="button"
                    disabled={busyPlatform === `oauth-${s.key}`}
                    onClick={() => handleConnectOAuth(s.key)}
                    className={`px-3 py-1.5 rounded-md border text-xs font-semibold transition-colors disabled:opacity-60 ${s.btnClass}`}
                  >
                    {busyPlatform === `oauth-${s.key}` ? 'Opening...' : `Connect ${s.label}`}
                  </button>
                )
              })}
            </div>
          </div>

          {hubBanner && (
            <div
              className={`p-3 rounded-lg text-xs font-medium leading-relaxed ${
                hubBanner.type === 'ok'
                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                  : hubBanner.type === 'info'
                    ? 'bg-slate-100 border border-slate-200 text-slate-700'
                    : 'bg-red-50 border border-red-200 text-red-700'
              }`}
            >
              {hubBanner.text}
            </div>
          )}
        </div>

        {/* Public Recruiter Portfolio Banner */}
        {user?.id && (
          <div className="mb-8 rounded-xl bg-gradient-to-r from-indigo-950 to-blue-900 text-white p-5 flex flex-col sm:flex-row justify-between sm:items-center gap-4 shadow-sm">
            <div>
              <span className="inline-block px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[11px] font-bold uppercase mb-1">
                Recruiter-Ready Proof
              </span>
              <h2 className="text-base font-bold">
                Share Your Verified Multi-Platform Algorithmic Portfolio
              </h2>
              <p className="text-xs text-blue-200 mt-0.5">
                Recruiters and hiring managers can inspect your live platform ratings, connected profiles, and official Accepted (AC) solves without logging in.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  try {
                    const url = `${window.location.origin}/portfolio/${user.id}`
                    await navigator.clipboard.writeText(url)
                    setCopiedPortfolio(true)
                    setTimeout(() => setCopiedPortfolio(false), 2000)
                  } catch {
                    // Ignore clipboard failure
                  }
                }}
                className="bg-white/10 border-white/25 text-white hover:bg-white/20"
              >
                {copiedPortfolio ? '✓ Link Copied' : 'Copy Portfolio Link'}
              </Button>
              <Button
                variant="primary"
                size="sm"
                href={`/portfolio/${user.id}`}
                className="bg-emerald-600 hover:bg-emerald-500"
              >
                Open Portfolio &#8599;
              </Button>
            </div>
          </div>
        )}

        {/* 4 Coding Platform Cards */}
        {loading ? (
          <div className="flex justify-center py-20">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {PLATFORM_DEFS.map((p) => {
              const conn = connections[p.key]
              const msg = messages[p.key]
              const meta = conn?.profile_metadata || {}

              return (
                <div
                  key={p.key}
                  className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 flex flex-col justify-between space-y-4"
                >
                  <div>
                    <div className="flex justify-between items-start gap-2 mb-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2.5 py-1 rounded-md text-xs font-bold border ${p.badgeClass}`}
                        >
                          {p.name}
                        </span>
                        {conn && (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                            {conn.is_verified ? 'Verified ✓' : 'Connected ✓'}
                          </span>
                        )}
                      </div>

                      {conn && (
                        <a
                          href={p.profileUrl(conn.handle)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-blue-600 hover:underline font-medium shrink-0"
                        >
                          @{conn.handle} &#8599;
                        </a>
                      )}
                    </div>

                    <p className="text-xs text-gray-500 mb-4">{p.capabilities}</p>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        name={`${p.key}_handle`}
                        value={handles[p.key] || ''}
                        onChange={(e) =>
                          setHandles((prev) => ({ ...prev, [p.key]: e.target.value }))
                        }
                        placeholder={p.placeholder}
                        className="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                      />
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={busyPlatform === p.key || !(handles[p.key] || '').trim()}
                        onClick={() => handleConnect(p.key)}
                      >
                        {busyPlatform === p.key ? 'Checking...' : conn ? 'Update' : 'Connect'}
                      </Button>
                      {conn && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={busyPlatform === `${p.key}-unlink`}
                          onClick={() => handleUnlink(p.key)}
                          className="text-red-600 hover:bg-red-50"
                        >
                          Unlink
                        </Button>
                      )}
                    </div>

                    {conn && Object.keys(meta).length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2 text-xs">
                        {meta.rating != null && (
                          <span className="px-2.5 py-1 bg-gray-100 text-gray-800 rounded font-medium">
                            Rating: <strong>{meta.rating}</strong>
                          </span>
                        )}
                        {meta.rank && (
                          <span className="px-2.5 py-1 bg-gray-100 text-gray-800 rounded font-medium capitalize">
                            Rank: <strong>{meta.rank}</strong>
                          </span>
                        )}
                        {meta.total_solved != null && (
                          <span className="px-2.5 py-1 bg-gray-100 text-gray-800 rounded font-medium">
                            Total Solved: <strong>{meta.total_solved}</strong>
                          </span>
                        )}
                        {meta.ranking != null && (
                          <span className="px-2.5 py-1 bg-gray-100 text-gray-800 rounded font-medium">
                            Global Rank: <strong>#{meta.ranking}</strong>
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {msg && (
                    <div
                      className={`p-2.5 rounded text-xs font-medium ${
                        msg.type === 'ok'
                          ? 'bg-green-50 text-green-800 border border-green-200'
                          : 'bg-red-50 text-red-700 border border-red-200'
                      }`}
                    >
                      {msg.text}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
