import type { Metadata } from 'next'
import Link from 'next/link'
import { Inter, JetBrains_Mono } from 'next/font/google'
import './globals.css'
import { ThemeProvider } from '@/components/ThemeProvider'
import { AuthProvider } from '@/components/AuthProvider'
import { BugReportWidget } from '@/components/BugReportWidget'
import { InteractiveDpBackground } from '@/components/InteractiveDpBackground'
import { SpotlightGuide } from '@/components/SpotlightGuide'

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
})

export const metadata: Metadata = {
  metadataBase: new URL('https://dia-three-gray.vercel.app'),
  title: {
    default: 'DIA — DSA Intelligence Agent',
    template: '%s | DIA — DSA Intelligence Agent',
  },
  description:
    'Master Brute Force → Better → Optimal DSA thinking with interactive state-machine simulations, user-kernel multi-language code editor, neural TTS, and verified judge sync.',
  openGraph: {
    title: 'DIA — DSA Intelligence Agent',
    description:
      'Train Brute Force → Better → Optimal intuition with interactive visualizers, 9-language Local OS Kernel IDE, and 4-judge verification.',
    url: 'https://dia-three-gray.vercel.app',
    siteName: 'DIA Arena',
    type: 'website',
  },
}

const PRE_PAINT_THEME_SCRIPT = `
try {
  var t = window.localStorage.getItem('dia_theme') || 'arena';
  var r = document.documentElement;
  if (t === 'vellum') r.classList.add('theme-vellum');
  if (t === 'rose-pine') r.classList.add('theme-rose-pine');
  r.dataset.diaTheme = (t === 'vellum' || t === 'rose-pine') ? t : 'arena';
} catch (e) {}
`

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: PRE_PAINT_THEME_SCRIPT }} />
      </head>
      <body className={`${inter.className} antialiased relative min-h-screen flex flex-col selection:bg-[var(--dia-accent)]/30`}>
        <ThemeProvider>
          <AuthProvider>
            <InteractiveDpBackground />
            <SpotlightGuide />
            <div className="relative z-10 min-h-screen flex flex-col flex-1">
              <div className="flex-1">{children}</div>
              <footer className="border-t border-[var(--dia-border-subtle)] bg-[var(--dia-surface)]/80 px-4 sm:px-6 lg:px-8 py-4 text-xs text-[var(--dia-muted)]">
                <div className="w-full max-w-[1800px] mx-auto flex flex-wrap items-center justify-between gap-3">
                  <div className="font-mono">
                    DIA // DSA Intelligence Agent · Brute Force → Optimal Study Studio
                  </div>
                  <div className="flex flex-wrap items-center gap-4 font-mono">
                    <Link href="/explore" className="hover:text-[var(--dia-fg)]">
                      Explore Guides
                    </Link>
                    <Link href="/visualizers" className="hover:text-[var(--dia-fg)]">
                      Visualizers
                    </Link>
                    <Link href="/playground" className="hover:text-[var(--dia-fg)]">
                      Code Editor
                    </Link>
                    <Link href="/cheatsheets" className="hover:text-[var(--dia-fg)]">
                      Cheat Sheets
                    </Link>
                    <Link href="/privacy" className="hover:text-[var(--dia-fg)]">
                      Privacy &amp; Data
                    </Link>
                    <Link href="/cookies" className="hover:text-[var(--dia-fg)]">
                      Cookies &amp; Storage
                    </Link>
                    <Link href="/terms" className="hover:text-[var(--dia-fg)]">
                      Terms
                    </Link>
                    <BugReportWidget />
                  </div>
                </div>
              </footer>
            </div>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
