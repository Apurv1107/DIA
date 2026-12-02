'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useRef, useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { Button } from '@/components/Button'
import { MotionCard } from '@/components/MotionCard'
import { get, post, del } from '@/lib/api'
import { useAuth } from '@/hooks/useAuth'
import { AuthGate } from '@/components/AuthGate'
import { PlatformConnection } from '@/types'
import { Award, CheckCircle2, ExternalLink, Link2, ShieldCheck, Zap } from 'lucide-react'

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
    badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/35',
    placeholder: 'Username (e.g., neetcode)',
    capabilities: 'Problem Import · Catalog Search · Profile Sync · Recent AC Verification',
    profileUrl: (h: string) => `https://leetcode.com/u/${h}/`,
  },
  {
    key: 'codeforces',
    name: 'Codeforces',
    badgeClass: 'bg-sky-500/15 text-sky-400 border-sky-500/35',
    placeholder: 'Handle (e.g., tourist)',
    capabilities: 'Official API Import · Live Rating & Rank · Full Submission AC Verification',
    profileUrl: (h: string) => `https://codeforces.com/profile/${h}`,
  },
  {
    key: 'codechef',
    name: 'CodeChef',
    badgeClass: 'bg-orange-500/15 text-orange-400 border-orange-500/35',
    placeholder: 'Username',
    capabilities: 'JSON API Import · Rating & Testcases · Solved Problem Sync',
    profileUrl: (h: string) => `https://www.codechef.com/users/${h}`,
  },
  {
    key: 'gfg',
    name: 'GeeksforGeeks',
    badgeClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35',
    placeholder: 'Username',
    capabilities: 'Practice API Import · Company Tags (Amazon, Google) · Profile Sync',
    profileUrl: (h: string) => `https://www.geeksforgeeks.org/user/${h}/`,
  },
]

const SOCIAL_DEFS = [
  {
    key: 'google',
    label: 'Google',
    btnClass: 'border-[var(--dia-border)] bg-[var(--dia-sub)] text-[var(--dia-fg)] hover:border-[var(--dia-accent)]',
  },
  {
    key: 'github',
    label: 'GitHub',
    btnClass: 'border-[var(--dia-border)] bg-[var(--dia-elevated)] text-[var(--dia-fg)] hover:border-[var(--dia-accent)]',
  },
  {
    key: 'codeforces',
    label: 'Codeforces',
    btnClass: 'border-[var(--dia-secondary)]/45 bg-[var(--dia-sub)] text-[var(--dia-secondary)] hover:border-[var(--dia-secondary)]',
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
  return (
    <AuthGate
      title="Sign in to connect Coding Platforms"
      description="Link Google, GitHub, Codeforces, LeetCode, CodeChef, and GFG handles to verify official Accepted solves."
    >
      <PlatformsContent />
    </AuthGate>
  )
}

function PlatformsContent() {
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
  const oauthCompletedRef = useRef(false)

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
    const handleOAuthPopupData = (data: {
      type?: string
      error?: string | null
      oauthConnected?: string | null
      autoVerified?: number
    }) => {
      if (data?.type !== 'DIA_OAUTH_POPUP_COMPLETE') return
      if (oauthCompletedRef.current) return
      oauthCompletedRef.current = true
      setBusyPlatform(null)
      if (data.error) {
        setHubBanner({ type: 'err', text: data.error })
      } else if (data.oauthConnected) {
        const cnt = data.autoVerified || 0
        setHubBanner({
          type: 'ok',
          text:
            cnt > 0
              ? `✓ Connected ${String(data.oauthConnected).toUpperCase()} and verified ${cnt} coding profile(s)!`
              : `✓ Connected ${String(data.oauthConnected).toUpperCase()}!`,
        })
        void loadAll()
      }
    }

    const onCompanionReady = () => setExtensionInstalled(true)
    const onWindowMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return

      if (event.data?.type === 'DIA_PONG_COMPANION') {
        setExtensionInstalled(true)
      }

      handleOAuthPopupData(event.data || {})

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

    let bc: BroadcastChannel | null = null
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel('dia_oauth_channel')
      bc.onmessage = (event) => handleOAuthPopupData(event.data || {})
    }

    return () => {
      window.removeEventListener('dia-companion-ready', onCompanionReady)
      window.removeEventListener('message', onWindowMessage)
      bc?.close()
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
    oauthCompletedRef.current = false
    try {
      const res = await get<{ auth_url: string }>(`/api/v1/oauth/${provider}/url?mode=connect`)
      const popup = openCenteredPopup(res.auth_url, 'DIA_OAUTH_CONNECT_POPUP')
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
    <div className="min-h-screen">
      <Navbar />
      <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mb-6">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase text-[var(--dia-accent)] mb-1">
              <Link2 className="w-3.5 h-3.5" />
              <span>Multi-Judge Sync &amp; Identity</span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-[var(--dia-fg)]">
              Connected Accounts
            </h1>
            <p className="text-sm text-[var(--dia-muted)] mt-1">
              Link your social and competitive programming accounts to sync ratings, questions, and solved progress.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            {user?.id && (
              <Button variant="outline" href={`/portfolio/${user.id}`}>
                <Award className="w-3.5 h-3.5" />
                <span>View Public Recruiter Portfolio</span>
              </Button>
            )}
            <Button variant="primary" href="/problems/new">
              Import or Browse Questions
            </Button>
          </div>
        </div>

        {/* Social & 1-Click Account Bar (Zero LinkedIn button) */}
        <MotionCard data-testid="one-click-connect-hub" className="mb-6 rounded-xl p-5 space-y-3">
          <div className="flex flex-col md:flex-row justify-between md:items-center gap-4">
            <div>
              <h2 className="text-base font-bold text-[var(--dia-fg)]">
                Social &amp; Single Sign-On
              </h2>
              <p className="text-xs text-[var(--dia-muted)] mt-0.5">
                Connect Google, GitHub, or Codeforces to verify your identity automatically.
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
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>{syncingExtension ? 'Syncing...' : 'Sync Browser Accounts'}</span>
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
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-xs font-semibold text-emerald-400"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {s.label}: <strong className="text-[var(--dia-fg)]">{labelHandle}</strong>
                      </span>
                      {linkedSocial && (
                        <button
                          type="button"
                          disabled={busyPlatform === `unlink-social-${s.key}`}
                          onClick={() => handleUnlinkSocial(s.key)}
                          className="text-[var(--dia-muted)] hover:text-rose-400 ml-1 font-bold"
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
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors disabled:opacity-60 ${s.btnClass}`}
                  >
                    {busyPlatform === `oauth-${s.key}` ? 'Opening...' : `Connect ${s.label}`}
                  </button>
                )
              })}
            </div>
          </div>

          {hubBanner && (
            <div
              className={`p-3 rounded-xl text-xs font-medium leading-relaxed border ${
                hubBanner.type === 'ok'
                  ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-400'
                  : hubBanner.type === 'info'
                    ? 'bg-[var(--dia-sub)] border-[var(--dia-border)] text-[var(--dia-fg)]'
                    : 'bg-rose-500/10 border-rose-500/35 text-rose-400'
              }`}
            >
              {hubBanner.text}
            </div>
          )}
        </MotionCard>

        {/* Public Recruiter Portfolio Banner */}
        {user?.id && (
          <MotionCard className="mb-8 rounded-xl p-5 flex flex-col sm:flex-row justify-between sm:items-center gap-4">
            <div>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 text-[11px] font-mono font-bold uppercase mb-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Recruiter-Ready Proof</span>
              </span>
              <h2 className="text-base font-bold text-[var(--dia-fg)]">
                Share Your Verified Multi-Platform Algorithmic Portfolio
              </h2>
              <p className="text-xs text-[var(--dia-muted)] mt-0.5">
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
                    // Ignore
                  }
                }}
              >
                {copiedPortfolio ? '✓ Link Copied' : 'Copy Portfolio Link'}
              </Button>
              <Button variant="primary" size="sm" href={`/portfolio/${user.id}`}>
                <span>Open Portfolio</span>
                <ExternalLink className="w-3 h-3" />
              </Button>
            </div>
          </MotionCard>
        )}

        {/* 4 Coding Platform Cards (preserving rounded-xl ancestor for Playwright!) */}
        {loading ? (
          <div className="flex justify-center py-20">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[var(--dia-accent)]" />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {PLATFORM_DEFS.map((p) => {
              const conn = connections[p.key]
              const msg = messages[p.key]
              const meta = conn?.profile_metadata || {}

              return (
                <MotionCard
                  key={p.key}
                  className="rounded-xl p-6 flex flex-col justify-between space-y-4"
                >
                  <div>
                    <div className="flex justify-between items-start gap-2 mb-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2.5 py-1 rounded-md text-xs font-mono font-bold border ${p.badgeClass}`}
                        >
                          {p.name}
                        </span>
                        {conn && (
                          <span className="px-2.5 py-0.5 rounded-md text-xs font-mono font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/35">
                            {conn.is_verified ? 'Verified ✓' : 'Connected ✓'}
                          </span>
                        )}
                      </div>

                      {conn && (
                        <a
                          href={p.profileUrl(conn.handle)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-mono text-[var(--dia-accent)] hover:underline font-medium shrink-0"
                        >
                          <span>@{conn.handle}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    <p className="text-xs text-[var(--dia-muted)] mb-4">{p.capabilities}</p>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        name={`${p.key}_handle`}
                        value={handles[p.key] || ''}
                        onChange={(e) =>
                          setHandles((prev) => ({ ...prev, [p.key]: e.target.value }))
                        }
                        placeholder={p.placeholder}
                        className="flex-1 px-3 py-2 border border-[var(--dia-border)] rounded-lg text-sm outline-none focus:border-[var(--dia-accent)]"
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
                          className="text-rose-400 hover:text-rose-300"
                        >
                          Unlink
                        </Button>
                      )}
                    </div>

                    {conn && Object.keys(meta).length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2 text-xs font-mono">
                        {meta.rating != null && (
                          <span className="px-2.5 py-1 bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] text-[var(--dia-fg)] rounded-lg font-medium">
                            Rating: <strong>{meta.rating}</strong>
                          </span>
                        )}
                        {meta.rank && (
                          <span className="px-2.5 py-1 bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] text-[var(--dia-fg)] rounded-lg font-medium capitalize">
                            Rank: <strong>{meta.rank}</strong>
                          </span>
                        )}
                        {meta.total_solved != null && (
                          <span className="px-2.5 py-1 bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] text-[var(--dia-fg)] rounded-lg font-medium">
                            Total Solved: <strong>{meta.total_solved}</strong>
                          </span>
                        )}
                        {meta.ranking != null && (
                          <span className="px-2.5 py-1 bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] text-[var(--dia-fg)] rounded-lg font-medium">
                            Global Rank: <strong>#{meta.ranking}</strong>
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {msg && (
                    <div
                      className={`p-2.5 rounded-lg text-xs font-medium border ${
                        msg.type === 'ok'
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/35'
                          : 'bg-rose-500/10 text-rose-400 border-rose-500/35'
                      }`}
                    >
                      {msg.text}
                    </div>
                  )}
                </MotionCard>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
