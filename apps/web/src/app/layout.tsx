import type { Metadata } from 'next'
import { Inter, JetBrains_Mono } from 'next/font/google'
import './globals.css'
import { ThemeProvider } from '@/components/ThemeProvider'
import { InteractiveDpBackground } from '@/components/InteractiveDpBackground'

export const dynamic = 'force-dynamic'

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
  title: 'DIA — DSA Intelligence Agent',
  description:
    'Master Brute Force → Better → Optimal DSA thinking with interactive simulations, user-kernel multi-language code editor, neural TTS, and verified judge sync.',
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
      <body className={`${inter.className} antialiased relative min-h-screen selection:bg-[var(--dia-accent)]/30`}>
        <ThemeProvider>
          <InteractiveDpBackground />
          <div className="relative z-10 min-h-screen">{children}</div>
        </ThemeProvider>
      </body>
    </html>
  )
}
