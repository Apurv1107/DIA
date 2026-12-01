import type { Metadata } from 'next'
import Link from 'next/link'
import { Navbar } from '@/components/Navbar'
import { MotionCard } from '@/components/MotionCard'
import { FileText } from 'lucide-react'

export const metadata: Metadata = {
  title: 'Terms of Service',
  description:
    'Terms of Service, fair-use academic integrity guidelines, local OS kernel rules, and AI study disclaimers for DIA (DSA Intelligence Agent).',
}

export default function TermsPage() {
  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase text-[var(--dia-accent)] mb-1">
            <FileText className="w-3.5 h-3.5" />
            <span>Fair Study &amp; Acceptable Use</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--dia-fg)]">
            Terms of Service
          </h1>
          <p className="text-sm text-[var(--dia-muted)] mt-1">
            Clear rules covering educational use, external coding judges, AI explanations, and local code execution.
          </p>
        </div>

        <MotionCard className="p-6 rounded-2xl space-y-5 text-sm text-[var(--dia-fg)]/90 leading-relaxed">
          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-[var(--dia-fg)]">
              1. Educational Purpose &amp; Contest Integrity
            </h2>
            <p>
              DIA is designed exclusively to help learners build genuine algorithmic intuition from Brute Force to Optimal solutions. You agree not to use DIA or the optional Browser Companion Extension during live graded exams, hiring assessments, or rated contests in violation of any host platform&apos;s (LeetCode, Codeforces, CodeChef, GeeksforGeeks) honour code or terms of service.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-[var(--dia-fg)]">
              2. AI-Generated Explanations &amp; Complexity Estimates
            </h2>
            <p>
              AI hints, multi-stage solutions, visual traces, neural voice explainers, and automated code reviews are provided &ldquo;as is&rdquo; for educational guidance. Models can occasionally hallucinate corner cases or recurrence bounds—always verify against boundary tests using DIA&apos;s interactive Stress Test tab before relying on any output.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-[var(--dia-fg)]">
              3. Local Browser Execution, OS Kernel &amp; Optional Cloud Compilers
            </h2>
            <ul className="list-disc list-inside space-y-1">
              <li>
                <strong>Browser Worker &amp; Pyodide:</strong> Executes code inside your browser tab at zero external exposure.
              </li>
              <li>
                <strong>Local OS Kernel (<code>dia_local_runner.py</code>):</strong> Runs natively under your own OS user account over a token-authenticated loopback bridge or Chrome Native Messaging pipe. You are responsible for all code you choose to execute locally.
              </li>
              <li>
                <strong>Wandbox Cloud Compiler Fallback (Opt-In):</strong> Disabled by default. Only when you explicitly enable cloud fallback in the Kernel settings drawer is source code + stdin transmitted to the third-party public Wandbox compiler API. Keep it disabled for proprietary or confidential code.
              </li>
            </ul>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-[var(--dia-fg)]">
              4. Account Ownership, Data Export &amp; Deletion
            </h2>
            <p>
              You retain ownership of notes and code drafts you author in DIA. You may export your account bundle as portable JSON or permanently erase your account and all associated records anytime on our{' '}
              <Link href="/privacy" className="text-[var(--dia-accent)] hover:underline font-medium">
                Privacy &amp; Data Controls
              </Link>{' '}
              page, and review all local browser keys on the{' '}
              <Link href="/cookies" className="text-[var(--dia-accent)] hover:underline font-medium">
                Cookies &amp; Storage
              </Link>{' '}
              page.
            </p>
          </section>
        </MotionCard>
      </main>
    </div>
  )
}
