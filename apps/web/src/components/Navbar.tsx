'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '@/hooks/useAuth'
import { Button } from './Button'

export function Navbar() {
  const { user, signOut } = useAuth()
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
    <nav className="bg-blue-900 text-white px-6 py-3 sticky top-0 z-50 shadow-sm">
      <div className="max-w-7xl mx-auto flex justify-between items-center">
        <div className="flex items-center space-x-8">
          <Link href="/" className="text-xl font-bold tracking-tight">
            DIA
          </Link>
          {user && (
            <div className="hidden sm:flex items-center space-x-1">
              {navItems.map((item) => {
                const active = pathname === item.href || pathname?.startsWith(`${item.href}/`)
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                      active
                        ? 'bg-blue-800 text-white'
                        : 'text-blue-100 hover:bg-blue-800/60 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </Link>
                )
              })}
            </div>
          )}
        </div>

        <div className="flex items-center space-x-3">
          {user ? (
            <>
              <span className="hidden md:inline text-xs text-blue-200">
                {user.full_name || user.email}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={async () => {
                  await signOut()
                  router.push('/login')
                }}
                className="text-white hover:bg-blue-800"
              >
                Sign Out
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="ghost"
                size="sm"
                href="/login"
                className="text-white hover:bg-blue-800"
              >
                Sign In
              </Button>
              <Button
                variant="primary"
                size="sm"
                href="/register"
                className="bg-blue-500 hover:bg-blue-400"
              >
                Get Started
              </Button>
            </>
          )}
        </div>
      </div>
    </nav>
  )
}
