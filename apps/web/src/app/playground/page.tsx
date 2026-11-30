'use client'

export const dynamic = 'force-dynamic'

import { useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { MotionCard } from '@/components/MotionCard'
import { CodeEditorWorkspace } from '@/components/CodeEditorWorkspace'
import { EditorLanguage } from '@/lib/codeRunner'
import { Code2, Cpu, Sparkles } from 'lucide-react'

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
  const [injectedCode, setInjectedCode] = useState<string | null>(null)
  const [injectedLang, setInjectedLang] = useState<EditorLanguage | null>(null)

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="w-full max-w-[1800px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        <div className="flex flex-col md:flex-row justify-between md:items-end gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold uppercase text-[var(--dia-accent)] mb-1">
              <Cpu className="w-3.5 h-3.5" />
              <span>User-Device Kernel &amp; Browser CPU Sandbox</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--dia-fg)] inline-flex items-center gap-2.5">
              <Code2 className="w-7 h-7 text-[var(--dia-accent)]" />
              <span>Multi-Language Code Editor</span>
            </h1>
            <p className="text-sm text-[var(--dia-muted)] mt-1">
              Test C++, Python, C, Java, JavaScript, TypeScript, Rust, GDScript, and Go independently using your own browser runtime or paired local OS kernel.
            </p>
          </div>
        </div>

        {/* Preset Quick-Load Snippets */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {QUICK_SNIPPETS.map((s) => (
            <MotionCard key={s.title} className="rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setInjectedLang(s.lang)
                  setInjectedCode(s.code)
                }}
                className="w-full text-left p-3.5 space-y-1 hover:opacity-100"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--dia-fg)] inline-flex items-center gap-1.5">
                    <Sparkles className="w-3 h-3 text-[var(--dia-accent)]" />
                    {s.title}
                  </span>
                  <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-[var(--dia-sub)] text-[var(--dia-secondary)]">
                    {s.lang}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--dia-muted)]">{s.desc}</p>
              </button>
            </MotionCard>
          ))}
        </div>

        <CodeEditorWorkspace
          storageKey="standalone-playground"
          externalCode={injectedCode}
          externalLanguage={injectedLang}
        />
      </div>
    </div>
  )
}
