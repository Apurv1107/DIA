'use client'

import Link from 'next/link'
import { useAuth } from '@/hooks/useAuth'
import { Button } from './Button'

export function Navbar() {
  const { user, signOut } = useAuth()

  if (!user) return null

  return (
    <nav className="bg-blue-900 text-white px-6 py-3 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto flex justify-between items-center">
        <Link href="/" className="text-xl font-bold tracking-tight">DIA</Link>
        <div className="space-x-4">
          <Link href="/dashboard" className="hover:text-blue-200">
            Dashboard
          </Link>
          <Link href="/problems" className="hover:text-blue-200">
            Problems
          </Link>
          <Button
            variant="ghost"
            onClick={() => signOut()}
            className="text-white hover:bg-blue-800"
          >
            Sign Out
          </Button>
        </div>
      </div>
    </nav>
  )
}
