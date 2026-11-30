import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import { ThemeProvider } from '@/components/ThemeProvider'
import { InteractiveDpBackground } from '@/components/InteractiveDpBackground'

export const dynamic = 'force-dynamic'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'DIA — DSA Intelligence Agent',
  description:
    'Master Brute Force → Better → Optimal DSA thinking with interactive visual simulations, on-the-go neural TTS, and verified judge sync.',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.className} relative min-h-screen selection:bg-orange-500/30`}>
        <ThemeProvider>
          <InteractiveDpBackground />
          <div className="relative z-10 min-h-screen">{children}</div>
        </ThemeProvider>
      </body>
    </html>
  )
}
