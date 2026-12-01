'use client'

import React from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/hooks/useAuth'
import { Navbar } from '@/components/Navbar'
import { MotionCard } from '@/components/MotionCard'
import { Button } from '@/components/Button'
import { Compass, Lock, Zap } from 'lucide-react'

export function AuthGate({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: React.ReactNode
}) {
  const { user, loading, demoSignIn, submitting } = useAuth()
  const router = useRouter()

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <div className="flex-1 flex items-center justify-center py-24">
          <div className="animate-spin rounded-full h-11 w-11 border-b-2 border-[var(--dia-accent)]" />
        </div>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <MotionCard className="max-w-lg w-full p-8 text-center space-y-4">
            <div className="w-11 h-11 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border)] mx-auto flex items-center justify-center text-[var(--dia-accent)]">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-bold text-[var(--dia-fg)]">{title}</h1>
            <p className="text-sm text-[var(--dia-muted)] leading-relaxed">{description}</p>
            <div className="flex flex-wrap justify-center gap-2.5 pt-2">
              <Button variant="primary" href="/login">
                Sign In
              </Button>
              <Button
                variant="outline"
                disabled={submitting}
                onClick={async () => {
                  const { error } = await demoSignIn()
                  if (!error) router.refresh()
                }}
              >
                <Zap className="w-4 h-4 text-[var(--dia-accent)]" />
                <span>{submitting ? 'Launching Demo...' : 'Try Isolated Demo'}</span>
              </Button>
              <Button variant="ghost" href="/explore">
                <Compass className="w-4 h-4" />
                <span>Explore Free Guides</span>
              </Button>
            </div>
          </MotionCard>
        </main>
      </div>
    )
  }

  return <>{children}</>
}
