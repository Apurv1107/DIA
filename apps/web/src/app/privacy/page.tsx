'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Navbar } from '@/components/Navbar'
import { MotionCard } from '@/components/MotionCard'
import { Button } from '@/components/Button'
import { useAuth } from '@/hooks/useAuth'
import { apiRequest, get, patch } from '@/lib/api'
import { Download, Lock, RefreshCw, Shield, Trash2 } from 'lucide-react'

export default function PrivacyPage() {
  const { user, refreshUser, signOut } = useAuth()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  async function patchPrivacy(body: Record<string, boolean>) {
    const token = localStorage.getItem('dia_token')
    if (!token) return
    setBusy(true)
    setStatusMsg('')
    try {
      await patch('/api/v1/auth/privacy', body)
      if (typeof body.allow_cloud_compiler === 'boolean') {
        try {
          const prevRaw = window.localStorage.getItem('dia_consent_v1')
          const prev =
            prevRaw && prevRaw !== 'true' && prevRaw !== 'false' ? JSON.parse(prevRaw) : {}
          window.localStorage.setItem(
            'dia_consent_v1',
            JSON.stringify({
              ...(prev && typeof prev === 'object' ? prev : {}),
              cloudCompiler: body.allow_cloud_compiler,
            })
          )
        } catch {
          // ignore storage failure
        }
      }
      await refreshUser()
      setStatusMsg('Privacy preference updated cleanly.')
    } catch {
      setStatusMsg('Unable to update privacy preference right now.')
    } finally {
      setBusy(false)
    }
  }

  async function handleExportJson() {
    const token = localStorage.getItem('dia_token')
    if (!token) return
    setBusy(true)
    try {
      const data = await get<Record<string, unknown>>('/api/v1/auth/export')
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `dia-export-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
      setStatusMsg('Data portability export downloaded as JSON.')
    } catch {
      setStatusMsg('Unable to export account data right now.')
    } finally {
      setBusy(false)
    }
  }

  async function handleDeleteAccount() {
    const token = localStorage.getItem('dia_token')
    if (!token) return
    setBusy(true)
    try {
      const res = await apiRequest('/api/v1/auth/me', {
        method: 'DELETE',
      })
      if (res.ok) {
        localStorage.removeItem('dia_token')
        localStorage.removeItem('dia_refresh_token')
        await signOut()
        router.push('/')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase text-[var(--dia-accent)] mb-1">
            <Shield className="w-3.5 h-3.5" />
            <span>Data Protection &amp; User Rights (GDPR / DPDP / CCPA)</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--dia-fg)]">
            Privacy Policy &amp; Data Controls
          </h1>
          <p className="text-sm text-[var(--dia-muted)] mt-1">
            Transparent summary of what DIA collects, which third-party AI/compiler subprocessors run, and one-click controls over your account data.
          </p>
        </div>

        {user && (
          <MotionCard className="p-6 rounded-2xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[var(--dia-fg)] inline-flex items-center gap-2">
                <Lock className="w-4 h-4 text-[var(--dia-accent)]" />
                <span>Your Account Privacy &amp; Rights Controls</span>
              </h2>
              <span className="text-xs font-mono text-[var(--dia-muted)]">{user.email}</span>
            </div>

            {statusMsg && (
              <div className="p-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-xs text-emerald-400">
                {statusMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="p-3.5 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="font-semibold text-[var(--dia-fg)]">Public Recruiter Portfolio</div>
                  <div className="text-[var(--dia-muted)]">Allow sharing your verified solves via `/portfolio/{user.id.slice(0, 8)}...`</div>
                </div>
                <input
                  type="checkbox"
                  checked={user.portfolio_public ?? true}
                  disabled={busy}
                  onChange={(e) => void patchPrivacy({ portfolio_public: e.target.checked })}
                />
              </label>

              <label className="p-3.5 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="font-semibold text-[var(--dia-fg)]">Cloud Compiler Fallback (Wandbox)</div>
                  <div className="text-[var(--dia-muted)]">Send C++/Rust/Java code to Wandbox only when Local OS Kernel is disconnected</div>
                </div>
                <input
                  type="checkbox"
                  checked={user.allow_cloud_compiler ?? false}
                  disabled={busy}
                  onChange={(e) => void patchPrivacy({ allow_cloud_compiler: e.target.checked })}
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <Button variant="outline" size="sm" disabled={busy} onClick={handleExportJson}>
                <Download className="w-3.5 h-3.5" />
                <span>Export My Data (JSON)</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={async () => {
                  localStorage.removeItem('dia_onboarding_done')
                  await patchPrivacy({ onboarding_completed: false })
                  router.push('/dashboard')
                }}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Replay Interactive Onboarding Tour</span>
              </Button>
              {!confirmDelete ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmDelete(true)}
                  className="text-rose-400 hover:bg-rose-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Account</span>
                </Button>
              ) : (
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={handleDeleteAccount}
                    className="border-rose-500 text-rose-400 hover:bg-rose-500/15"
                  >
                    Confirm Permanent Deletion
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
                    Cancel
                  </Button>
                </div>
              )}
            </div>
          </MotionCard>
        )}

        <MotionCard className="p-6 rounded-2xl space-y-4 text-sm text-[var(--dia-fg)]/90 leading-relaxed">
          <h2 className="text-base font-bold text-[var(--dia-fg)]">1. Data We Store</h2>
          <ul className="list-disc list-inside space-y-1 text-xs text-[var(--dia-muted)]">
            <li><strong>Account Profile:</strong> Email, optional display name, bcrypt password hash, and privacy preference flags in Neon PostgreSQL.</li>
            <li><strong>Study Workspace:</strong> Imported DSA problems, AI-generated 3-stage analyses, learning status, confidence ratings, private notes, and linked judge handles.</li>
            <li><strong>Zero Server Persistence for Local Runs:</strong> JavaScript, TypeScript, GDScript, and Python code executed in browser Workers / Pyodide or via your paired Local OS Kernel (`127.0.0.1:47821`) never persists on DIA servers unless you explicitly click Save.</li>
          </ul>

          <h2 className="text-base font-bold text-[var(--dia-fg)] pt-2">2. Third-Party Subprocessors &amp; AI Flows</h2>
          <ul className="list-disc list-inside space-y-1 text-xs text-[var(--dia-muted)]">
            <li><strong>Hosting &amp; Database:</strong> Vercel (frontend edge), Render &amp; Cloudflare (API TLS proxy), and Neon Serverless PostgreSQL (AES-256 at rest).</li>
            <li><strong>AI Reasoning &amp; Neural Voice:</strong> Groq, Google Gemini, OpenRouter, and Microsoft Edge TTS receive only problem statements and prompt structures—never your email or password.</li>
            <li><strong>Optional Cloud Compiler Fallback:</strong> If you enable Cloud Compiler Fallback while offline from your Local OS Kernel, compiled source snippets are sent directly to Wandbox (`wandbox.org`). Disable the toggle above or connect your Local OS Kernel for 100% local execution.</li>
          </ul>

          <h2 className="text-base font-bold text-[var(--dia-fg)] pt-2">3. Encryption, Retention &amp; Your Rights</h2>
          <p className="text-xs text-[var(--dia-muted)]">
            All traffic uses HTTPS/TLS 1.3 with HSTS (`max-age=31536000; includeSubDomains; preload`). You may export all records as portable JSON or permanently erase your account and all cascaded problems, analyses, solutions, and platform connections at any time above. Isolated Demo sessions (`@demo.dia.local`) carry private portfolios disabled by default.
          </p>
        </MotionCard>
      </main>
    </div>
  )
}
