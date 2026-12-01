import Link from 'next/link'
import { Navbar } from '@/components/Navbar'
import { MotionCard } from '@/components/MotionCard'
import { Button } from '@/components/Button'
import { BookOpen, Code2, Compass, Zap } from 'lucide-react'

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

export default function CheatSheetsPage() {
  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase text-[var(--dia-accent)] mb-1">
              <BookOpen className="w-3.5 h-3.5" />
              <span>Public Reference · Zero Sign-In</span>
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

        {/* Pattern Signal Decision Table */}
        <MotionCard className="overflow-hidden rounded-2xl">
          <div className="p-5 border-b border-[var(--dia-border-subtle)] flex items-center justify-between">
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

        {/* Competitive Programming Fast Starter Templates */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <MotionCard className="p-5 rounded-2xl space-y-2">
            <div className="font-mono text-xs font-bold text-[var(--dia-accent)]">C++20 FAST I/O</div>
            <pre className="p-3 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] font-mono text-xs overflow-x-auto text-[var(--dia-fg)]">
{`#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    // Use long long for prefix/DP sums > 2e9
}`}
            </pre>
          </MotionCard>

          <MotionCard className="p-5 rounded-2xl space-y-2">
            <div className="font-mono text-xs font-bold text-[var(--dia-accent)]">PYTHON 3 RECURSION + STDIN</div>
            <pre className="p-3 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] font-mono text-xs overflow-x-auto text-[var(--dia-fg)]">
{`import sys
sys.setrecursionlimit(200_000)
input = sys.stdin.readline

# Binary Search invariant: lo < hi, hi = mid`}
            </pre>
          </MotionCard>

          <MotionCard className="p-5 rounded-2xl space-y-2">
            <div className="font-mono text-xs font-bold text-[var(--dia-accent)]">RUST COMPETITIVE BUFFER</div>
            <pre className="p-3 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] font-mono text-xs overflow-x-auto text-[var(--dia-fg)]">
{`use std::io::{self, Read};

fn main() {
    let mut buf = String::new();
    io::stdin().read_to_string(&mut buf).unwrap();
    let mut it = buf.split_whitespace();
}`}
            </pre>
          </MotionCard>
        </div>

        <MotionCard className="p-6 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[var(--dia-fg)]">
              Want AI-powered SM-2 revision tracking on your weak patterns?
            </h2>
            <p className="text-xs text-[var(--dia-muted)] mt-0.5">
              Sign in or try an isolated Demo session to track confidence ratings and verify official judge solves.
            </p>
          </div>
          <Link
            href="/register"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)] font-semibold text-xs shrink-0"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Start Free Workspace</span>
          </Link>
        </MotionCard>
      </main>
    </div>
  )
}
