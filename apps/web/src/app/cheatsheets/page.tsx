'use client'

import { useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { MotionCard } from '@/components/MotionCard'
import { Button } from '@/components/Button'
import { useAuth } from '@/hooks/useAuth'
import { BarChart3, BookOpen, Check, Code2, Compass, Copy, Lock, RotateCcw, Zap } from 'lucide-react'

const PATTERN_MATRIX = [
  {
    signal: 'Sorted array / monotonic predicate / "minimize maximum"',
    pattern: 'Binary Search on Answer',
    time: 'O(n log M)',
    space: 'O(1)',
    pitfall: 'Off-by-one loop invariants (`lo < hi` vs `lo <= hi`) & integer overflow in `mid`.',
  },
  {
    signal: 'Pair sum, palindrome, container area on sorted/indexed array',
    pattern: 'Converging Two Pointers',
    time: 'O(n)',
    space: 'O(1)',
    pitfall: 'Not proving why advancing one pointer never discards the true optimum.',
  },
  {
    signal: 'Longest/shortest contiguous subarray satisfying constraint',
    pattern: 'Variable Sliding Window',
    time: 'O(n)',
    space: 'O(k)',
    pitfall: 'Using sliding window when negative numbers break monotonicity.',
  },
  {
    signal: 'Next greater/smaller element, histogram max rectangle',
    pattern: 'Monotonic Stack / Deque',
    time: 'O(n)',
    space: 'O(n)',
    pitfall: 'Duplicate comparisons (`<` vs `<=`) causing wrong boundary spans.',
  },
  {
    signal: 'Dynamic connectivity, cycle detection, MST',
    pattern: 'Disjoint Set Union (DSU)',
    time: 'O(α(n))',
    space: 'O(n)',
    pitfall: 'Forgetting path compression OR union-by-size/rank.',
  },
  {
    signal: 'Overlapping subproblems, knapsack, grid paths, strings',
    pattern: 'Dynamic Programming (1D/2D)',
    time: 'O(states × trans)',
    space: 'O(N) / O(1)',
    pitfall: 'Wrong loop iteration order when compressing 2D DP down to 1D.',
  },
]

const STARTER_TEMPLATES = [
  {
    id: 'cpp-io',
    title: 'C++20 FAST I/O',
    code: `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    // Use long long for prefix/DP sums > 2e9
}`,
  },
  {
    id: 'py-rec',
    title: 'PYTHON 3 RECURSION + STDIN',
    code: `import sys
sys.setrecursionlimit(200_000)
input = sys.stdin.readline

# Binary Search invariant: lo < hi, hi = mid`,
  },
  {
    id: 'rust-buf',
    title: 'RUST COMPETITIVE BUFFER',
    code: `use std::io::{self, Read};

fn main() {
    let mut buf = String::new();
    io::stdin().read_to_string(&mut buf).unwrap();
    let mut it = buf.split_whitespace();
}`,
  },
]

export default function CheatSheetsPage() {
  const { user, loading: authLoading } = useAuth()
  const isAuthed = Boolean(user)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  async function handleCopyTemplate(id: string, code: string) {
    if (!isAuthed) return
    try {
      await navigator.clipboard.writeText(code)
      setCopiedId(id)
      setTimeout(() => setCopiedId(null), 1800)
    } catch {
      // Clipboard blocked
    }
  }

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase text-[var(--dia-accent)] mb-1">
              <BookOpen className="w-3.5 h-3.5" />
              <span>
                {isAuthed
                  ? 'Studio Reference · Full Template Access'
                  : 'Public Reference · Constraint-to-Pattern Matrix'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--dia-fg)]">
              DSA Pattern Recognition &amp; Complexity Cheat Sheets
            </h1>
            <p className="text-sm text-[var(--dia-muted)] mt-1">
              Spot constraint cues immediately during interviews and contests, then practice templates live.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" href="/explore">
              <Compass className="w-3.5 h-3.5" />
              <span>Interactive Guides</span>
            </Button>
            <Button variant="primary" size="sm" href="/playground">
              <Code2 className="w-3.5 h-3.5" />
              <span>Test in Code Editor</span>
            </Button>
          </div>
        </div>

        {/* Pattern Signal Decision Table (Free for All Visitors) */}
        <MotionCard className="overflow-hidden rounded-2xl">
          <div className="p-5 border-b border-[var(--dia-border-subtle)] flex items-center justify-between gap-3 flex-wrap">
            <h2 className="text-base font-bold text-[var(--dia-fg)]">
              Constraint-to-Pattern Decision Matrix
            </h2>
            <span className="text-[11px] font-mono text-[var(--dia-muted)]">
              N ≤ 10⁵ → O(N log N) or O(N) · N ≤ 20 → Bitmask / Backtrack
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[var(--dia-sub)] text-[var(--dia-muted)] font-mono uppercase text-[11px]">
                  <th className="p-3.5">Problem Signal / Cue</th>
                  <th className="p-3.5">Pattern</th>
                  <th className="p-3.5">Target Time</th>
                  <th className="p-3.5">Space</th>
                  <th className="p-3.5">Common Pitfall</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--dia-border-subtle)]">
                {PATTERN_MATRIX.map((row) => (
                  <tr key={row.pattern} className="hover:bg-[var(--dia-sub)]/60">
                    <td className="p-3.5 text-[var(--dia-fg)]">{row.signal}</td>
                    <td className="p-3.5 font-bold text-[var(--dia-accent)] font-mono">{row.pattern}</td>
                    <td className="p-3.5 font-mono text-[var(--dia-secondary)]">{row.time}</td>
                    <td className="p-3.5 font-mono text-[var(--dia-muted)]">{row.space}</td>
                    <td className="p-3.5 text-[var(--dia-muted)]">{row.pitfall}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </MotionCard>

        {/* Competitive Programming Starter Templates (Blur-gated for guests) */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[var(--dia-fg)]">
              Competitive I/O &amp; Recursion Boilerplates
            </h2>
            {!isAuthed && (
              <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--dia-accent)]">
                <Lock className="w-3.5 h-3.5" />
                <span>Sign in free to unlock &amp; copy templates</span>
              </span>
            )}
          </div>

          <div className="relative">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {STARTER_TEMPLATES.map((tpl) => (
                <MotionCard key={tpl.id} className="p-5 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-mono text-xs font-bold text-[var(--dia-accent)]">
                      {tpl.title}
                    </div>
                    {isAuthed && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleCopyTemplate(tpl.id, tpl.code)}
                      >
                        {copiedId === tpl.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedId === tpl.id ? 'Copied' : 'Copy'}</span>
                      </Button>
                    )}
                  </div>
                  <pre
                    className={`p-3 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] font-mono text-xs overflow-x-auto text-[var(--dia-fg)] ${
                      !isAuthed ? 'blur-[6px] select-none pointer-events-none opacity-65' : ''
                    }`}
                  >
                    {tpl.code}
                  </pre>
                </MotionCard>
              ))}
            </div>

            {!authLoading && !isAuthed && (
              <div className="mt-4 p-5 rounded-2xl bg-[var(--dia-surface-solid)] border border-[var(--dia-border)] flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[var(--dia-sub)] border border-[var(--dia-border)] flex items-center justify-center text-[var(--dia-accent)] shrink-0">
                    <Lock className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[var(--dia-fg)]">
                      Starter Templates Locked for Guests
                    </div>
                    <p className="text-xs text-[var(--dia-muted)]">
                      Create a free account or sign in to unlock C++20, Python 3 recursion, and Rust competitive templates.
                    </p>
                  </div>
                </div>
                <div className="flex gap-2 shrink-0">
                  <Button variant="primary" size="sm" href="/register">
                    Create Free Account
                  </Button>
                  <Button variant="outline" size="sm" href="/login">
                    Sign In
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Auth-Aware Bottom CTA (Zero login prompts when logged in) */}
        <MotionCard className="p-6 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4">
          {isAuthed ? (
            <>
              <div>
                <h2 className="text-base font-bold text-[var(--dia-fg)]">
                  Ready to drill your weakest DSA patterns with SM-2 spaced repetition?
                </h2>
                <p className="text-xs text-[var(--dia-muted)] mt-0.5">
                  Jump straight to your overdue revision queue or inspect your pattern mastery analytics.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <Button variant="primary" size="sm" href="/revisions">
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Open Revision Queue</span>
                </Button>
                <Button variant="outline" size="sm" href="/analytics">
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>View Analytics</span>
                </Button>
              </div>
            </>
          ) : (
            <>
              <div>
                <h2 className="text-base font-bold text-[var(--dia-fg)]">
                  Want AI-powered SM-2 revision tracking on your weak patterns?
                </h2>
                <p className="text-xs text-[var(--dia-muted)] mt-0.5">
                  Sign in or try an isolated Demo session to track confidence ratings and verify official judge solves.
                </p>
              </div>
              <div className="flex gap-2 shrink-0">
                <Button variant="primary" size="sm" href="/register">
                  <Zap className="w-3.5 h-3.5" />
                  <span>Start Free Workspace</span>
                </Button>
                <Button variant="outline" size="sm" href="/login">
                  <span>Sign In</span>
                </Button>
              </div>
            </>
          )}
        </MotionCard>
      </main>
    </div>
  )
}
