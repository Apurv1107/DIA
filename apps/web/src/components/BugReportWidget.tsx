'use client'

import { useEffect, useRef, useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { Button } from '@/components/Button'
import { MotionCard } from '@/components/MotionCard'
import {
  Bug,
  CheckCircle2,
  FileText,
  HelpCircle,
  Image as ImageIcon,
  Paperclip,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8001'
const MAX_FILES = 3
const MAX_FILE_BYTES = 5 * 1024 * 1024
const ALLOWED_EXTS = ['.jpg', '.jpeg', '.png', '.svg', '.pdf']

function getExtension(name: string): string {
  const idx = name.lastIndexOf('.')
  return idx >= 0 ? name.slice(idx).toLowerCase() : ''
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function BugReportWidget() {
  const { user } = useAuth()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('ui_theme')
  const [severity, setSeverity] = useState('medium')
  const [pageUrl, setPageUrl] = useState('')
  const [reporterName, setReporterName] = useState('')
  const [reporterEmail, setReporterEmail] = useState('')
  const [steps, setSteps] = useState('')
  const [expected, setExpected] = useState('')
  const [actual, setActual] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [dragging, setDragging] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState<{
    report_id: string
    message: string
    email_delivered: boolean
    attachment_count: number
  } | null>(null)

  useEffect(() => {
    if (!open) return
    if (typeof window !== 'undefined') {
      setPageUrl(window.location.href)
    }
    if (user) {
      setReporterName((prev) => prev || user.full_name || '')
      setReporterEmail((prev) => prev || user.email || '')
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, user])

  function addCandidateFiles(incoming: FileList | File[] | null) {
    if (!incoming) return
    setError('')
    const list = Array.from(incoming)
    const next = [...files]

    for (const file of list) {
      if (next.length >= MAX_FILES) {
        setError(`You can attach up to ${MAX_FILES} files per bug report.`)
        break
      }
      const ext = getExtension(file.name)
      if (!ALLOWED_EXTS.includes(ext)) {
        setError(`"${file.name}" skipped — only JPG, PNG, SVG, and PDF files are supported.`)
        continue
      }
      if (file.size <= 0) {
        setError(`"${file.name}" is empty.`)
        continue
      }
      if (file.size > MAX_FILE_BYTES) {
        setError(`"${file.name}" exceeds the 5 MB per-file limit.`)
        continue
      }
      if (!next.some((f) => f.name === file.name && f.size === file.size)) {
        next.push(file)
      }
    }
    setFiles(next)
  }

  function resetForm() {
    setTitle('')
    setCategory('ui_theme')
    setSeverity('medium')
    setSteps('')
    setExpected('')
    setActual('')
    setFiles([])
    setError('')
    setSubmitted(null)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    if (title.trim().length < 3) {
      setError('Please enter a short bug summary (at least 3 characters).')
      return
    }
    if (steps.trim().length < 10) {
      setError('Please describe steps to reproduce (at least 10 characters).')
      return
    }

    setSubmitting(true)
    try {
      const fd = new FormData()
      fd.append('title', title.trim())
      fd.append('category', category)
      fd.append('severity', severity)
      fd.append('page_url', pageUrl.trim())
      fd.append('reporter_name', reporterName.trim())
      fd.append('reporter_email', reporterEmail.trim())
      fd.append('steps_to_reproduce', steps.trim())
      fd.append('expected_behavior', expected.trim())
      fd.append('actual_behavior', actual.trim())

      const diagnostics = {
        theme: typeof document !== 'undefined' ? document.documentElement.dataset.diaTheme || 'arena' : 'unknown',
        viewport: typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'unknown',
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
        loggedInUserId: user?.id || null,
      }
      fd.append('diagnostics', JSON.stringify(diagnostics))

      for (const f of files) {
        fd.append('attachments', f, f.name)
      }

      const headers: Record<string, string> = {}
      const token =
        typeof window !== 'undefined' ? window.localStorage.getItem('dia_token') : null
      if (token) headers['Authorization'] = `Bearer ${token}`

      const res = await fetch(`${API_URL}/api/v1/feedback/bug-report`, {
        method: 'POST',
        headers,
        body: fd,
      })

      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(body?.detail || `Failed to submit bug report (${res.status})`)
      }

      setSubmitted({
        report_id: body.report_id,
        message: body.message,
        email_delivered: Boolean(body.email_delivered),
        attachment_count: Number(body.attachment_count || 0),
      })
    } catch (err: any) {
      setError(err?.message || 'Unable to send bug report right now. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <button
        type="button"
        data-testid="found-bug-trigger"
        onClick={() => {
          setSubmitted(null)
          setError('')
          setOpen(true)
        }}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[var(--dia-border)] bg-[var(--dia-sub)] text-[var(--dia-fg)] hover:border-[var(--dia-accent)] hover:text-[var(--dia-accent)] transition-colors font-mono text-xs font-semibold"
      >
        <Bug className="w-3.5 h-3.5 text-[var(--dia-accent)]" />
        <span>Found a Bug</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="bug-report-modal-title"
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false)
          }}
        >
          <MotionCard className="w-full max-w-2xl rounded-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
            {/* Modal Header */}
            <div className="px-5 py-4 bg-[var(--dia-sub)] border-b border-[var(--dia-border-subtle)] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <span className="p-2 rounded-lg bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)]">
                  <Bug className="w-4 h-4" />
                </span>
                <div>
                  <h2
                    id="bug-report-modal-title"
                    className="text-base font-bold text-[var(--dia-fg)]"
                  >
                    Report a Bug / Send Screenshot &amp; Document
                  </h2>
                  <p className="text-[11px] font-mono text-[var(--dia-muted)]">
                    Direct developer inbox delivery · JPG, PNG, SVG &amp; PDF supported
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close bug report form"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg text-[var(--dia-muted)] hover:text-[var(--dia-fg)] hover:bg-[var(--dia-surface-solid)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {submitted ? (
                <div className="py-6 text-center space-y-4">
                  <div className="w-12 h-12 rounded-full bg-emerald-500/15 border border-emerald-500/40 mx-auto flex items-center justify-center text-emerald-400">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs font-mono font-bold text-emerald-400">
                      TICKET {submitted.report_id}
                    </div>
                    <h3 className="text-lg font-bold text-[var(--dia-fg)]">
                      Thank you for helping improve DIA!
                    </h3>
                    <p className="text-xs text-[var(--dia-muted)] max-w-md mx-auto leading-relaxed">
                      {submitted.message}
                    </p>
                  </div>
                  <div className="flex justify-center gap-2 pt-2">
                    <Button variant="outline" size="sm" onClick={resetForm}>
                      Submit Another Report
                    </Button>
                    <Button variant="primary" size="sm" onClick={() => setOpen(false)}>
                      Back to App
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Step-by-Step How to Fill Guide */}
                  <div className="p-3.5 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border)] space-y-2 text-xs">
                    <div className="font-mono font-bold text-[var(--dia-accent)] inline-flex items-center gap-1.5">
                      <HelpCircle className="w-3.5 h-3.5" />
                      <span>HOW TO FILL OUT THIS BUG REPORT</span>
                    </div>
                    <ol className="list-decimal list-inside space-y-1 text-[var(--dia-fg)]/90 leading-relaxed">
                      <li>
                        <strong>Summarize &amp; tag severity:</strong> Give a short title and pick the area + impact level.
                      </li>
                      <li>
                        <strong>Write clear reproduction steps:</strong> Note which button or page caused it, what you expected, and what actually happened.
                      </li>
                      <li>
                        <strong>Attach screenshots or PDFs:</strong> Upload up to <strong>3 files</strong> (<code>.jpg</code>, <code>.png</code>, <code>.svg</code>, or <code>.pdf</code>, max 5 MB each). Browser size, theme &amp; page URL are included automatically.
                      </li>
                    </ol>
                  </div>

                  <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1">
                          Your Name (Optional)
                        </label>
                        <input
                          type="text"
                          value={reporterName}
                          onChange={(e) => setReporterName(e.target.value)}
                          placeholder="Ada Lovelace"
                          className="w-full px-3 py-2 rounded-lg border border-[var(--dia-border)] outline-none focus:border-[var(--dia-accent)]"
                        />
                      </div>
                      <div>
                        <label className="block font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1">
                          Contact Email (Optional Reply-To)
                        </label>
                        <input
                          type="email"
                          value={reporterEmail}
                          onChange={(e) => setReporterEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full px-3 py-2 rounded-lg border border-[var(--dia-border)] outline-none focus:border-[var(--dia-accent)]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1">
                        Bug Title *
                      </label>
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={160}
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="e.g., OAuth popup did not redirect back on Safari"
                        className="w-full px-3 py-2 rounded-lg border border-[var(--dia-border)] outline-none focus:border-[var(--dia-accent)]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1">
                          Area / Feature
                        </label>
                        <select
                          value={category}
                          onChange={(e) => setCategory(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-[var(--dia-border)] outline-none focus:border-[var(--dia-accent)]"
                        >
                          <option value="ui_theme">UI / Theme / Mobile Layout</option>
                          <option value="auth_oauth">Auth / OAuth Login</option>
                          <option value="ai_analysis">AI Analysis &amp; Hint Ladder</option>
                          <option value="visualizers">Algorithm Visualizers / TTS</option>
                          <option value="code_editor">Code Editor / Local OS Kernel</option>
                          <option value="judge_sync">Platform Sync / Portfolio</option>
                          <option value="other">Other</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1">
                          Severity
                        </label>
                        <select
                          value={severity}
                          onChange={(e) => setSeverity(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-[var(--dia-border)] outline-none focus:border-[var(--dia-accent)]"
                        >
                          <option value="low">Low (Visual / Copy)</option>
                          <option value="medium">Medium (Workflow Issue)</option>
                          <option value="high">High (Feature Broken)</option>
                          <option value="critical">Critical (Crash / Data Loss)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1">
                          Page URL
                        </label>
                        <input
                          type="text"
                          value={pageUrl}
                          onChange={(e) => setPageUrl(e.target.value)}
                          placeholder="/dashboard"
                          className="w-full px-3 py-2 rounded-lg border border-[var(--dia-border)] font-mono outline-none focus:border-[var(--dia-accent)]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1">
                        Steps to Reproduce *
                      </label>
                      <textarea
                        rows={3}
                        required
                        minLength={10}
                        maxLength={4000}
                        value={steps}
                        onChange={(e) => setSteps(e.target.value)}
                        placeholder="1. Go to ... &#10;2. Click ... &#10;3. Observe error..."
                        className="w-full px-3 py-2 rounded-lg border border-[var(--dia-border)] outline-none focus:border-[var(--dia-accent)]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1">
                          Expected Behavior
                        </label>
                        <textarea
                          rows={2}
                          maxLength={2000}
                          value={expected}
                          onChange={(e) => setExpected(e.target.value)}
                          placeholder="What should happen?"
                          className="w-full px-3 py-2 rounded-lg border border-[var(--dia-border)] outline-none focus:border-[var(--dia-accent)]"
                        />
                      </div>
                      <div>
                        <label className="block font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1">
                          Actual Behavior / Console Error
                        </label>
                        <textarea
                          rows={2}
                          maxLength={2000}
                          value={actual}
                          onChange={(e) => setActual(e.target.value)}
                          placeholder="What happened instead?"
                          className="w-full px-3 py-2 rounded-lg border border-[var(--dia-border)] outline-none focus:border-[var(--dia-accent)]"
                        />
                      </div>
                    </div>

                    {/* Multi-Format File Dropzone (JPG, PNG, SVG, PDF) */}
                    <div className="space-y-2">
                      <label className="block font-mono font-semibold uppercase text-[var(--dia-muted)]">
                        Attachments — JPG, PNG, SVG, PDF (Max 3 files, 5 MB each)
                      </label>
                      <div
                        onDragOver={(e) => {
                          e.preventDefault()
                          setDragging(true)
                        }}
                        onDragLeave={() => setDragging(false)}
                        onDrop={(e) => {
                          e.preventDefault()
                          setDragging(false)
                          addCandidateFiles(e.dataTransfer.files)
                        }}
                        onClick={() => fileInputRef.current?.click()}
                        className={`p-4 rounded-xl border-2 border-dashed cursor-pointer text-center transition-colors ${
                          dragging
                            ? 'border-[var(--dia-accent)] bg-[var(--dia-accent)]/10'
                            : 'border-[var(--dia-border)] bg-[var(--dia-sub)] hover:border-[var(--dia-accent)]'
                        }`}
                      >
                        <input
                          ref={fileInputRef}
                          type="file"
                          multiple
                          accept=".jpg,.jpeg,.png,.svg,.pdf,image/jpeg,image/png,image/svg+xml,application/pdf"
                          className="hidden"
                          onChange={(e) => {
                            addCandidateFiles(e.target.files)
                            e.target.value = ''
                          }}
                        />
                        <Upload className="w-5 h-5 text-[var(--dia-accent)] mx-auto mb-1.5" />
                        <div className="font-semibold text-[var(--dia-fg)]">
                          Click to upload or drag &amp; drop files here
                        </div>
                        <div className="text-[11px] font-mono text-[var(--dia-muted)] mt-0.5">
                          Supported: .jpg, .png, .svg screenshots or .pdf crash/trace documents
                        </div>
                      </div>

                      {files.length > 0 && (
                        <ul className="space-y-1.5">
                          {files.map((f, idx) => {
                            const ext = getExtension(f.name)
                            const isPdf = ext === '.pdf'
                            return (
                              <li
                                key={`${f.name}-${idx}`}
                                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)]"
                              >
                                <span className="inline-flex items-center gap-2 min-w-0">
                                  {isPdf ? (
                                    <FileText className="w-3.5 h-3.5 text-[var(--dia-accent)] shrink-0" />
                                  ) : (
                                    <ImageIcon className="w-3.5 h-3.5 text-[var(--dia-secondary)] shrink-0" />
                                  )}
                                  <span className="font-mono text-[var(--dia-fg)] truncate">
                                    {f.name}
                                  </span>
                                  <span className="text-[10px] font-mono text-[var(--dia-muted)] shrink-0">
                                    {formatBytes(f.size)}
                                  </span>
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Remove ${f.name}`}
                                  onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                                  className="text-rose-400 hover:text-rose-300 p-1"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </li>
                            )
                          })}
                        </ul>
                      )}
                    </div>

                    {error && (
                      <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/35 text-rose-400">
                        {error}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--dia-border-subtle)]">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[var(--dia-muted)]">
                        <Paperclip className="w-3 h-3" />
                        <span>{files.length}/3 file(s) attached</span>
                      </span>
                      <div className="flex gap-2">
                        <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
                          Cancel
                        </Button>
                        <Button type="submit" variant="primary" size="sm" disabled={submitting}>
                          <Send className="w-3.5 h-3.5" />
                          <span>{submitting ? 'Sending Bug Report...' : 'Submit Bug Report'}</span>
                        </Button>
                      </div>
                    </div>
                  </form>
                </>
              )}
            </div>
          </MotionCard>
        </div>
      )}
    </>
  )
}
