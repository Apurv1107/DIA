'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '@/hooks/useAuth'
import { useDiaTheme } from './ThemeProvider'
import { Button } from './Button'
import { hasSpotlightTourForPath } from './SpotlightGuide'
import {
  BarChart3,
  BookOpen,
  Code2,
  Compass,
  Cpu,
  Flame,
  HelpCircle,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  RotateCcw,
  Shield,
  Sparkles,
  Sun,
  X,
} from 'lucide-react'
import { AiEngineModal } from './AiEngineModal'
import { getAiEngineConfig, AiEngineMode } from '@/lib/aiEngine'

export function Navbar() {
  const { user, signOut } = useAuth()
  const { theme, toggleTheme, setTheme } = useDiaTheme()
  const pathname = usePathname()
  const router = useRouter()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [aiModalOpen, setAiModalOpen] = useState(false)
  const [aiMode, setAiMode] = useState<AiEngineMode>('cloud')

  useEffect(() => {
    setAiMode(getAiEngineConfig().mode)
    const onOpen = () => setAiModalOpen(true)
    const onChanged = (e: Event) => {
      const detail = (e as CustomEvent).detail
      if (detail?.mode) setAiMode(detail.mode)
      else setAiMode(getAiEngineConfig().mode)
    }
    window.addEventListener('dia:open-ai-engine', onOpen)
    window.addEventListener('dia:ai-engine-changed', onChanged)
    return () => {
      window.removeEventListener('dia:open-ai-engine', onOpen)
      window.removeEventListener('dia:ai-engine-changed', onChanged)
    }
  }, [])

  const authedNavItems = [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/problems', label: 'Problems', icon: Compass },
    { href: '/visualizers', label: 'Visualizers', icon: Cpu },
    { href: '/playground', label: 'Code Editor', icon: Code2 },
    { href: '/explore', label: 'Explore', icon: Sparkles },
    { href: '/cheatsheets', label: 'Cheat Sheets', icon: BookOpen },
    { href: '/platforms', label: 'Platforms', icon: Link2 },
    { href: '/revisions', label: 'Revisions', icon: RotateCcw },
    { href: '/analytics', label: 'Analytics', icon: BarChart3 },
  ]

  const publicNavItems = [
    { href: '/explore', label: 'Explore', icon: Sparkles },
    { href: '/visualizers', label: 'Visualizers', icon: Cpu },
    { href: '/playground', label: 'Code Editor', icon: Code2 },
    { href: '/cheatsheets', label: 'Cheat Sheets', icon: BookOpen },
  ]

  const navItems = user ? authedNavItems : publicNavItems

  return (
    <nav className="sticky top-0 z-50 border-b border-[var(--dia-border)] bg-[var(--dia-surface)] px-3 sm:px-6 lg:px-8 py-2">
      <div className="w-full max-w-[1800px] mx-auto flex justify-between items-center gap-2">
        <div className="flex items-center gap-4 lg:gap-5">
          <Link
            href="/"
            className="flex items-center gap-2 font-bold tracking-tight text-base sm:text-lg text-[var(--dia-fg)] shrink-0"
          >
            <span className="px-2 py-0.5 rounded-md bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)] font-mono text-xs font-bold">
              DIA
            </span>
            <span className="hidden xl:inline font-mono text-xs text-[var(--dia-muted)]">
              // {theme === 'rose-pine' ? 'ROSE_PINE' : theme === 'vellum' ? 'SPEC_VELLUM' : 'ALGO_ARENA'}
            </span>
          </Link>

          <div className="hidden md:flex items-center gap-1 flex-wrap">
            {navItems.map((item) => {
              const active = pathname === item.href || pathname?.startsWith(`${item.href}/`)
              const Icon = item.icon
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold transition-colors ${
                    active
                      ? 'bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)] shadow-sm'
                      : 'text-[var(--dia-muted)] hover:text-[var(--dia-fg)] hover:bg-[var(--dia-sub)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </Link>
              )
            })}
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* 3-Theme Switcher */}
          <div
            role="group"
            aria-label="Theme Switcher"
            className="inline-flex items-center gap-0.5 sm:gap-1 p-0.5 rounded-lg border border-[var(--dia-border)] bg-[var(--dia-sub)]"
          >
            <button
              type="button"
              data-testid="theme-toggle"
              onClick={toggleTheme}
              title="Toggle between Rust Arena (Dark) and Oxide Vellum (Light)"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-mono font-semibold transition-all ${
                theme === 'arena' || theme === 'vellum'
                  ? 'bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)]'
                  : 'text-[var(--dia-muted)] hover:text-[var(--dia-fg)]'
              }`}
            >
              {theme === 'vellum' ? (
                <>
                  <Flame className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Rust Arena</span>
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Vellum Light</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="theme-rose-pine"
              onClick={() => setTheme('rose-pine')}
              title="Switch to Rosé'n Pine (Pink & Black)"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-mono font-semibold transition-all ${
                theme === 'rose-pine'
                  ? 'bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)] shadow-sm'
                  : 'text-[var(--dia-muted)] hover:text-[#ff6ba9]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Rosé</span>
              <span className="hidden sm:inline">&apos;n Pine</span>
            </button>
          </div>

          <div className="hidden md:flex items-center gap-2">
            <button
              type="button"
              data-testid="ai-engine-trigger"
              onClick={() => setAiModalOpen(true)}
              title="Configure AI Engine (Cloud Pool / Local Ollama / BYOK)"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--dia-border)] bg-[var(--dia-sub)] text-[11px] font-mono font-semibold text-[var(--dia-fg)] hover:border-[var(--dia-accent)] transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--dia-accent)]" />
              <span>{aiMode === 'local_ollama' ? 'Local AI' : aiMode === 'byok' ? 'BYOK' : 'AI Engine'}</span>
            </button>
            {hasSpotlightTourForPath(pathname) && (
              <button
                type="button"
                data-testid="page-guide-trigger"
                onClick={() => window.dispatchEvent(new CustomEvent('dia-start-page-tour'))}
                title="Start interactive per-page spotlight guide"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--dia-border)] bg-[var(--dia-sub)] text-[11px] font-mono font-semibold text-[var(--dia-accent)] hover:border-[var(--dia-accent)] transition-colors"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Guide</span>
              </button>
            )}
            {user ? (
              <>
                <Link
                  href="/privacy"
                  title="Privacy & Data Controls"
                  className="p-1.5 rounded-lg text-[var(--dia-muted)] hover:text-[var(--dia-fg)] hover:bg-[var(--dia-sub)]"
                >
                  <Shield className="w-3.5 h-3.5" />
                </Link>
                <span className="hidden xl:inline text-xs font-mono text-[var(--dia-muted)] px-1">
                  {user.full_name || user.email}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    await signOut()
                    router.push('/login')
                  }}
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </Button>
              </>
            ) : (
              <>
                <Button variant="ghost" size="sm" href="/login">
                  Sign In
                </Button>
                <Button variant="primary" size="sm" href="/register">
                  Get Started
                </Button>
              </>
            )}
          </div>

          {/* Mobile Drawer Trigger */}
          <button
            type="button"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden p-1.5 rounded-lg border border-[var(--dia-border)] bg-[var(--dia-sub)] text-[var(--dia-fg)]"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Collapsible Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden pt-3 pb-2 mt-2 border-t border-[var(--dia-border-subtle)] space-y-2">
          <div className="grid grid-cols-2 gap-1.5">
            {navItems.map((item) => {
              const active = pathname === item.href || pathname?.startsWith(`${item.href}/`)
              const Icon = item.icon
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-mono font-semibold ${
                    active
                      ? 'bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)]'
                      : 'text-[var(--dia-muted)] bg-[var(--dia-sub)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </Link>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--dia-border-subtle)]">
            <div className="flex items-center gap-3 text-xs font-mono text-[var(--dia-muted)]">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false)
                  setAiModalOpen(true)
                }}
                className="inline-flex items-center gap-1 text-[var(--dia-fg)] font-semibold hover:underline"
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--dia-accent)]" />
                <span>{aiMode === 'local_ollama' ? 'Local AI' : aiMode === 'byok' ? 'BYOK' : 'AI Engine'}</span>
              </button>
              {hasSpotlightTourForPath(pathname) && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false)
                    window.dispatchEvent(new CustomEvent('dia-start-page-tour'))
                  }}
                  className="inline-flex items-center gap-1 text-[var(--dia-accent)] font-semibold hover:underline"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Guide</span>
                </button>
              )}
              <Link href="/privacy" onClick={() => setMobileOpen(false)} className="hover:text-[var(--dia-fg)]">
                Privacy
              </Link>
              <Link href="/cookies" onClick={() => setMobileOpen(false)} className="hover:text-[var(--dia-fg)]">
                Cookies
              </Link>
            </div>
            {user ? (
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  setMobileOpen(false)
                  await signOut()
                  router.push('/login')
                }}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </Button>
            ) : (
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" href="/login" onClick={() => setMobileOpen(false)}>
                  Sign In
                </Button>
                <Button variant="primary" size="sm" href="/register" onClick={() => setMobileOpen(false)}>
                  Get Started
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
      <AiEngineModal isOpen={aiModalOpen} onClose={() => setAiModalOpen(false)} />
    </nav>
  )
}
