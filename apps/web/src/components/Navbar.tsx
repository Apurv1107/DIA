'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '@/hooks/useAuth'
import { useDiaTheme } from './ThemeProvider'
import { Button } from './Button'

export function Navbar() {
  const { user, signOut } = useAuth()
  const { theme, toggleTheme } = useDiaTheme()
  const pathname = usePathname()
  const router = useRouter()

  const navItems = [
    { href: '/dashboard', label: 'Dashboard' },
    { href: '/problems', label: 'Problems' },
    { href: '/platforms', label: 'Platforms' },
    { href: '/revisions', label: 'Revisions' },
    { href: '/analytics', label: 'Analytics' },
  ]

  return (
    <nav className="sticky top-0 z-50 border-b border-[var(--dia-border)] bg-[var(--dia-surface)] px-4 sm:px-6 lg:px-8 py-3">
      <div className="w-full max-w-[1800px] mx-auto flex justify-between items-center gap-4">
        <div className="flex items-center space-x-6">
          <Link href="/" className="flex items-center gap-2 font-extrabold tracking-tight text-lg text-[var(--dia-fg)]">
            <span className="px-2 py-0.5 rounded bg-orange-600 text-white font-mono text-xs font-bold">
              DIA
            </span>
            <span className="hidden md:inline font-mono text-xs text-[var(--dia-muted)]">
              // ALGO_ARENA
            </span>
          </Link>
          {user && (
            <div className="hidden sm:flex items-center space-x-1">
              {navItems.map((item) => {
                const active = pathname === item.href || pathname?.startsWith(`${item.href}/`)
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`px-3 py-1.5 rounded-md text-xs font-mono font-semibold transition-colors ${
                      active
                        ? 'bg-orange-600 text-white shadow-sm'
                        : 'text-[var(--dia-muted)] hover:text-[var(--dia-fg)] hover:bg-orange-500/10'
                    }`}
                  >
                    {item.label}
                  </Link>
                )
              })}
            </div>
          )}
        </div>

        <div className="flex items-center space-x-2.5">
          {/* Dual-Mode Theme Switcher: Rust DP Matrix Arena (Dark) <-> Oxide Spec Vellum (Light) */}
          <button
            type="button"
            data-testid="theme-toggle"
            onClick={toggleTheme}
            title="Switch between Rust DP Matrix Arena (Dark) and Oxide Spec Vellum (Light)"
            className="px-2.5 py-1.5 rounded-lg border border-[var(--dia-border)] bg-[var(--dia-sub)] text-[11px] font-mono font-semibold text-[var(--dia-fg)] hover:border-[var(--dia-accent)] transition-all"
          >
            {theme === 'arena' ? '☀ Vellum Light' : '🦀 Rust Arena'}
          </button>

          {user ? (
            <>
              <span className="hidden lg:inline text-xs font-mono text-[var(--dia-muted)]">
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
                Sign Out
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
    </nav>
  )
}
