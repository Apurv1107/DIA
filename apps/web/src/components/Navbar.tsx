'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '@/hooks/useAuth'
import { useDiaTheme } from './ThemeProvider'
import { Button } from './Button'
import {
  BarChart3,
  Code2,
  Compass,
  Flame,
  LayoutDashboard,
  Link2,
  LogOut,
  RotateCcw,
  Sparkles,
  Sun,
} from 'lucide-react'

export function Navbar() {
  const { user, signOut } = useAuth()
  const { theme, toggleTheme, setTheme } = useDiaTheme()
  const pathname = usePathname()
  const router = useRouter()

  const authedNavItems = [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/problems', label: 'Problems', icon: Compass },
    { href: '/playground', label: 'Code Editor', icon: Code2 },
    { href: '/platforms', label: 'Platforms', icon: Link2 },
    { href: '/revisions', label: 'Revisions', icon: RotateCcw },
    { href: '/analytics', label: 'Analytics', icon: BarChart3 },
  ]

  const publicNavItems = [
    { href: '/playground', label: 'Code Editor', icon: Code2 },
  ]

  const navItems = user ? authedNavItems : publicNavItems

  return (
    <nav className="sticky top-0 z-50 border-b border-[var(--dia-border)] bg-[var(--dia-surface)] px-4 sm:px-6 lg:px-8 py-2.5">
      <div className="w-full max-w-[1800px] mx-auto flex flex-wrap justify-between items-center gap-3">
        <div className="flex items-center gap-4 sm:gap-6">
          <Link
            href="/"
            className="flex items-center gap-2 font-bold tracking-tight text-lg text-[var(--dia-fg)]"
          >
            <span className="px-2 py-0.5 rounded-md bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)] font-mono text-xs font-bold">
              DIA
            </span>
            <span className="hidden xl:inline font-mono text-xs text-[var(--dia-muted)]">
              // {theme === 'rose-pine' ? 'ROSE_PINE' : theme === 'vellum' ? 'SPEC_VELLUM' : 'ALGO_ARENA'}
            </span>
          </Link>

          <div className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const active = pathname === item.href || pathname?.startsWith(`${item.href}/`)
              const Icon = item.icon
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-colors ${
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

        <div className="flex items-center gap-2 flex-wrap">
          {/* 3-Theme Switcher: Rust Arena (Dark) · Oxide Vellum (Light) · Rosé'n Pine (Pink & Black) */}
          <div
            role="group"
            aria-label="Theme Switcher"
            className="inline-flex items-center gap-1 p-0.5 rounded-lg border border-[var(--dia-border)] bg-[var(--dia-sub)]"
          >
            <button
              type="button"
              data-testid="theme-toggle"
              onClick={toggleTheme}
              title="Toggle between Rust Arena (Dark) and Oxide Vellum (Light)"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold transition-all ${
                theme === 'arena' || theme === 'vellum'
                  ? 'bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)]'
                  : 'text-[var(--dia-muted)] hover:text-[var(--dia-fg)]'
              }`}
            >
              {theme === 'arena' ? (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  <span>Vellum Light</span>
                </>
              ) : theme === 'vellum' ? (
                <>
                  <Flame className="w-3.5 h-3.5" />
                  <span>Rust Arena</span>
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  <span>Vellum Light</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="theme-rose-pine"
              onClick={() => setTheme('rose-pine')}
              title="Switch to Rosé'n Pine (Pink & Black)"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold transition-all ${
                theme === 'rose-pine'
                  ? 'bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)] shadow-sm'
                  : 'text-[var(--dia-muted)] hover:text-[#ff6ba9]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Rosé&apos;n Pine</span>
            </button>
          </div>

          {user ? (
            <>
              <span className="hidden lg:inline text-xs font-mono text-[var(--dia-muted)] px-1">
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
      </div>

      {/* Compact mobile nav bar so Code Editor & key routes remain 1-tap on phones */}
      {navItems.length > 0 && (
        <div className="flex md:hidden items-center gap-1.5 overflow-x-auto pt-2 mt-2 border-t border-[var(--dia-border-subtle)]">
          {navItems.map((item) => {
            const active = pathname === item.href || pathname?.startsWith(`${item.href}/`)
            const Icon = item.icon
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold whitespace-nowrap ${
                  active
                    ? 'bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)]'
                    : 'text-[var(--dia-muted)] bg-[var(--dia-sub)]'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{item.label}</span>
              </Link>
            )
          })}
        </div>
      )}
    </nav>
  )
}
