'use client'

import { useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { MotionCard } from '@/components/MotionCard'
import { Button } from '@/components/Button'
import { Cookie } from 'lucide-react'

const STORAGE_AUDIT = [
  {
    key: 'HTTP Cookies (document.cookie / Set-Cookie)',
    type: 'None Set',
    purpose: 'DIA sets zero advertising, tracking, or analytics cookies on visitors.',
    category: 'None',
  },
  {
    key: 'dia_token',
    type: 'localStorage',
    purpose: 'Stores your active authentication Bearer JWT (revoked server-side on Sign Out).',
    category: 'Strictly Necessary (Signed-In Only)',
  },
  {
    key: 'dia_refresh_token',
    type: 'localStorage',
    purpose: 'Stores rotating session refresh token for auth renewal (cleared on Sign Out).',
    category: 'Strictly Necessary (Signed-In Only)',
  },
  {
    key: 'dia_theme',
    type: 'localStorage',
    purpose: 'Remembers your selected theme (Rust Arena, Oxide Vellum, or Rosé\'n Pine) pre-paint.',
    category: 'Functional Preference',
  },
  {
    key: 'dia_onboarding_done',
    type: 'localStorage',
    purpose: 'Remembers whether the 5-step Arena Quick-Start onboarding tour has been completed or dismissed.',
    category: 'Functional Preference',
  },
  {
    key: 'dia_code_<scope>_<lang>',
    type: 'localStorage',
    purpose: 'Preserves unsaved Monaco code drafts in Practice Mode and Playground locally.',
    category: 'Functional Preference',
  },
  {
    key: 'dia_local_runner_token / dia_kernel_disconnected',
    type: 'localStorage',
    purpose: 'Pairs 127.0.0.1:47821 OS Kernel securely and remembers explicit Disconnect choice.',
    category: 'Strictly Necessary (Kernel Bridge Only)',
  },
  {
    key: 'dia_consent_v1',
    type: 'localStorage',
    purpose: 'Stores your explicit opt-in consent before sending code to the third-party Wandbox cloud compiler.',
    category: 'Functional / Privacy Preference',
  },
  {
    key: 'dia_ai_engine_v1',
    type: 'localStorage',
    purpose: 'Stores your selected AI reasoning engine (DIA Cloud Pool, Local Ollama/LM Studio model, or browser-only BYOK API key never stored on DIA servers).',
    category: 'Functional / User Preference',
  },
]

export default function CookiesPage() {
  const [cleared, setCleared] = useState(false)

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase text-[var(--dia-accent)] mb-1">
            <Cookie className="w-3.5 h-3.5" />
            <span>Zero Tracking Cookies · Transparent Storage</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--dia-fg)]">
            Site Cookie &amp; Browser Storage Policy
          </h1>
          <p className="text-sm text-[var(--dia-muted)] mt-1">
            DIA uses zero third-party ad pixels or analytics cookies. Everything stored locally in your browser is strictly for session auth, theme selection, local code drafts, and Local Kernel pairing.
          </p>
        </div>

        <MotionCard className="overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[var(--dia-sub)] text-[var(--dia-muted)] font-mono uppercase text-[11px]">
                  <th className="p-3.5">Key / Mechanism</th>
                  <th className="p-3.5">Storage</th>
                  <th className="p-3.5">Category</th>
                  <th className="p-3.5">Purpose</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--dia-border-subtle)]">
                {STORAGE_AUDIT.map((row) => (
                  <tr key={row.key}>
                    <td className="p-3.5 font-mono font-bold text-[var(--dia-accent)]">{row.key}</td>
                    <td className="p-3.5 font-mono text-[var(--dia-muted)]">{row.type}</td>
                    <td className="p-3.5 text-[var(--dia-secondary)]">{row.category}</td>
                    <td className="p-3.5 text-[var(--dia-fg)]/90">{row.purpose}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </MotionCard>

        <MotionCard className="p-5 rounded-2xl flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[var(--dia-muted)]">
            Clear non-essential local drafts and kernel pairing preferences stored in this browser anytime:
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                for (const k of Object.keys(localStorage)) {
                  if (k.startsWith('dia_code_') || k === 'dia_local_runner_token' || k === 'dia_onboarding_done') {
                    localStorage.removeItem(k)
                  }
                }
                setCleared(true)
              }}
            >
              Clear Local Drafts &amp; Kernel Storage
            </Button>
            {cleared && <span className="text-xs font-mono text-emerald-400">Cleared!</span>}
          </div>
        </MotionCard>
      </main>
    </div>
  )
}
