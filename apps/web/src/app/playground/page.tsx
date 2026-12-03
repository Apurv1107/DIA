'use client'

export const dynamic = 'force-dynamic'

import { useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { MotionCard } from '@/components/MotionCard'
import { Button } from '@/components/Button'
import { CodeEditorWorkspace } from '@/components/CodeEditorWorkspace'
import { useAuth } from '@/hooks/useAuth'
import { EditorLanguage } from '@/lib/codeRunner'
import { Code2, Cpu, Lock, Sparkles } from 'lucide-react'

const GUEST_SNIPPET_LANGS = new Set<EditorLanguage>(['python', 'javascript'])

const QUICK_SNIPPETS: Array<{
  title: string
  lang: EditorLanguage
  desc: string
  code: string
}> = [
  {
    title: 'Two Sum (Python WASM)',
    lang: 'python',
    desc: 'Hash map single-pass lookup on browser Pyodide',
    code: `nums = [2, 7, 11, 15]\ntarget = 9\nseen = {}\nfor i, x in enumerate(nums):\n    if target - x in seen:\n        print("Indices:", [seen[target - x], i])\n    seen[x] = i\n`,
  },
  {
    title: 'Sliding Window (JavaScript)',
    lang: 'javascript',
    desc: 'Zero-latency browser CPU Web Worker run',
    code: `const arr = [2, 1, 5, 1, 3, 2];\nconst k = 3;\nlet win = 0, best = 0;\nfor (let i = 0; i < arr.length; i++) {\n  win += arr[i];\n  if (i >= k) win -= arr[i - k];\n  if (i >= k - 1) best = Math.max(best, win);\n}\nconsole.log("Max window sum:", best);\n`,
  },
  {
    title: 'GDScript Grid Kadane',
    lang: 'gdscript',
    desc: 'Runs GDScript algorithm cleanly in browser CPU',
    code: `func kadane(nums):\n\tvar best = nums[0]\n\tvar cur = 0\n\tfor x in nums:\n\t\tcur = max(x, cur + x)\n\t\tbest = max(best, cur)\n\treturn best\n\nfunc _ready():\n\tprint("GDScript optimal max subarray = ", kadane([-2, 1, -3, 4, -1, 2, 1, -5, 4]))\n`,
  },
  {
    title: 'Rust Optimal Partition',
    lang: 'rust',
    desc: 'Zero-allocation adjacent transition invariant',
    code: `fn main() {\n    let p = vec![3, 1, 5, 2, 4];\n    let k = 2;\n    let switches = p.windows(2).filter(|w| (w[0] <= k) != (w[1] <= k)).count();\n    println!("Color switches = {}, valid contiguous = {}", switches, switches <= 1);\n}\n`,
  },
]

export default function CodePlaygroundPage() {
  const { user, loading: authLoading } = useAuth()
  const isAuthed = Boolean(user)
  const [injectedCode, setInjectedCode] = useState<string | null>(null)
  const [injectedLang, setInjectedLang] = useState<EditorLanguage | null>(null)
  const [lockedNotice, setLockedNotice] = useState<string | null>(null)

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="w-full max-w-[1800px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        <div className="flex flex-col md:flex-row justify-between md:items-end gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold uppercase text-[var(--dia-accent)] mb-1">
              <Cpu className="w-3.5 h-3.5" />
              <span>
                {isAuthed
                  ? 'User-Device Kernel & Browser CPU Sandbox'
                  : 'Guest Sandbox Preview · Python 3 & JavaScript'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--dia-fg)] inline-flex items-center gap-2.5">
              <Code2 className="w-7 h-7 text-[var(--dia-accent)]" />
              <span>Multi-Language Code Editor</span>
            </h1>
            <p className="text-sm text-[var(--dia-muted)] mt-1">
              {isAuthed
                ? 'Test C++, Python, C, Java, JavaScript, TypeScript, Rust, GDScript, and Go independently using your own browser runtime or paired local OS kernel.'
                : 'Guests can run Python 3 (Pyodide) and JavaScript directly in-browser. Sign in free to unlock all 9 languages, Local OS Kernel, Stress Test, and Big-O Profiler.'}
            </p>
          </div>
          {!authLoading && !isAuthed && (
            <div className="flex gap-2 shrink-0">
              <Button variant="primary" size="sm" href="/register">
                Unlock All 9 Languages
              </Button>
              <Button variant="outline" size="sm" href="/login">
                Sign In
              </Button>
            </div>
          )}
        </div>

        {/* Preset Quick-Load Snippets */}
        <div data-tour="playground-snippets" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {QUICK_SNIPPETS.map((s) => {
            const locked = !isAuthed && !GUEST_SNIPPET_LANGS.has(s.lang)
            return (
              <MotionCard key={s.title} className={`rounded-xl ${locked ? 'opacity-80' : ''}`}>
                <button
                  type="button"
                  onClick={() => {
                    if (locked) {
                      setLockedNotice(
                        `${s.title} (${s.lang.toUpperCase()}) requires a free DIA account. Sign in to unlock C++, Rust, Java, Go, TypeScript, and GDScript.`
                      )
                      return
                    }
                    setLockedNotice(null)
                    setInjectedLang(s.lang)
                    setInjectedCode(s.code)
                  }}
                  className="w-full text-left p-3.5 space-y-1 hover:opacity-100"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--dia-fg)] inline-flex items-center gap-1.5">
                      {locked ? (
                        <Lock className="w-3 h-3 text-[var(--dia-accent)]" />
                      ) : (
                        <Sparkles className="w-3 h-3 text-[var(--dia-accent)]" />
                      )}
                      {s.title}
                    </span>
                    <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-[var(--dia-sub)] text-[var(--dia-secondary)]">
                      {s.lang}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--dia-muted)]">{s.desc}</p>
                </button>
              </MotionCard>
            )
          })}
        </div>

        {lockedNotice && !isAuthed && (
          <MotionCard className="p-4 rounded-xl border-[var(--dia-accent)]/40 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-[var(--dia-fg)]">
              <Lock className="w-4 h-4 text-[var(--dia-accent)] shrink-0" />
              <span>{lockedNotice}</span>
            </div>
            <div className="flex gap-2 shrink-0">
              <Button variant="primary" size="sm" href="/register">
                Create Free Account
              </Button>
              <Button variant="outline" size="sm" href="/login">
                Sign In
              </Button>
            </div>
          </MotionCard>
        )}

        <CodeEditorWorkspace
          storageKey="standalone-playground"
          externalCode={injectedCode}
          externalLanguage={injectedLang}
        />
      </div>
    </div>
  )
}
