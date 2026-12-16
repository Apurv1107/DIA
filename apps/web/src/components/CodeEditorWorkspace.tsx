'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import { MotionCard } from './MotionCard'
import { Button } from './Button'
import { useDiaTheme } from './ThemeProvider'
import {
  buildJudgeSubmitUrl,
  CodeRunResult,
  ComplexityBenchmarkResult,
  connectLocalKernelOneClick,
  disconnectLocalKernel,
  EditorLanguage,
  KERNEL_DISCONNECTED_STORAGE_KEY,
  KERNEL_TOKEN_STORAGE_KEY,
  KernelConnectionMode,
  probeAnyLocalKernel,
  profileEmpiricalComplexity,
  runBoundaryStressSuite,
  runCodeLocally,
  StressCaseItem,
  SUPPORTED_LANGUAGES,
} from '@/lib/codeRunner'
import { patch, post } from '@/lib/api'
import { getAiEngineConfig, runLocalCodeReview } from '@/lib/aiEngine'
import { useAuth } from '@/hooks/useAuth'
import {
  Activity,
  Check,
  Code2,
  Copy,
  Cpu,
  ExternalLink,
  FlaskConical,
  Lock,
  Plug,
  PlugZap,
  Play,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Terminal,
  Unplug,
} from 'lucide-react'

const MonacoEditor = dynamic(() => import('@monaco-editor/react'), {
  ssr: false,
})

function registerCustomMonacoConfig(monaco: any) {
  if (!monaco || monaco.__diaConfigured) return
  monaco.__diaConfigured = true

  monaco.editor.defineTheme('dia-arena', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'keyword', foreground: 'f97316', fontStyle: 'bold' },
      { token: 'comment', foreground: '71717a', fontStyle: 'italic' },
      { token: 'string', foreground: '34d399' },
      { token: 'number', foreground: 'fbbf24' },
    ],
    colors: {
      'editor.background': '#0b0b0f',
      'editor.foreground': '#f4f4f5',
      'editorLineNumber.foreground': '#52525b',
      'editorLineNumber.activeForeground': '#f97316',
      'editor.selectionBackground': '#ea580c38',
    },
  })

  monaco.editor.defineTheme('dia-vellum', {
    base: 'vs',
    inherit: true,
    rules: [
      { token: 'keyword', foreground: 'c2410c', fontStyle: 'bold' },
      { token: 'comment', foreground: '78716c', fontStyle: 'italic' },
      { token: 'string', foreground: '047857' },
    ],
    colors: {
      'editor.background': '#fffdf9',
      'editor.foreground': '#141210',
      'editorLineNumber.foreground': '#a8a29e',
      'editorLineNumber.activeForeground': '#c2410c',
      'editor.selectionBackground': '#ea580c24',
    },
  })

  monaco.editor.defineTheme('dia-rose-pine', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'keyword', foreground: 'ff6ba9', fontStyle: 'bold' },
      { token: 'comment', foreground: '908caa', fontStyle: 'italic' },
      { token: 'string', foreground: '6ee7b7' },
      { token: 'number', foreground: 'f6c177' },
    ],
    colors: {
      'editor.background': '#0f0a16',
      'editor.foreground': '#fdf2f8',
      'editorLineNumber.foreground': '#6e6a86',
      'editorLineNumber.activeForeground': '#ff6ba9',
      'editor.selectionBackground': '#ec489938',
    },
  })

  if (!monaco.languages.getLanguages().some((l: any) => l.id === 'gdscript')) {
    monaco.languages.register({ id: 'gdscript' })
    monaco.languages.setMonarchTokensProvider('gdscript', {
      keywords: [
        'func',
        'var',
        'const',
        'if',
        'elif',
        'else',
        'for',
        'in',
        'while',
        'return',
        'pass',
        'break',
        'continue',
        'extends',
        'class_name',
        'and',
        'or',
        'not',
        'true',
        'false',
        'null',
      ],
      tokenizer: {
        root: [
          [/#.*$/, 'comment'],
          [/"([^"\\]|\\.)*"/, 'string'],
          [/'([^'\\]|\\.)*'/, 'string'],
          [/\b\d+(\.\d+)?\b/, 'number'],
          [
            /[a-zA-Z_]\w*/,
            {
              cases: {
                '@keywords': 'keyword',
                '@default': 'identifier',
              },
            },
          ],
        ],
      },
    })
  }
}

function readLocalCloudConsent(): boolean | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem('dia_consent_v1')
    if (!raw) return null
    if (raw === 'true') return true
    if (raw === 'false') return false
    const parsed = JSON.parse(raw)
    return typeof parsed?.cloudCompiler === 'boolean' ? parsed.cloudCompiler : null
  } catch {
    return null
  }
}

function writeLocalCloudConsent(enabled: boolean): void {
  if (typeof window === 'undefined') return
  try {
    const prevRaw = window.localStorage.getItem('dia_consent_v1')
    const prev =
      prevRaw && prevRaw !== 'true' && prevRaw !== 'false' ? JSON.parse(prevRaw) : {}
    window.localStorage.setItem(
      'dia_consent_v1',
      JSON.stringify({ ...(prev && typeof prev === 'object' ? prev : {}), cloudCompiler: enabled })
    )
  } catch {
    // ignore storage failure
  }
}

const GUEST_LANGUAGES: EditorLanguage[] = ['python', 'javascript']

export function CodeEditorWorkspace({
  storageKey = 'global-playground',
  problemId,
  problemPlatform,
  problemUrl,
  externalCode,
  externalLanguage,
  onAfterJudgeSubmit,
}: {
  storageKey?: string
  problemId?: string
  problemPlatform?: string | null
  problemUrl?: string | null
  externalCode?: string | null
  externalLanguage?: EditorLanguage | null
  onAfterJudgeSubmit?: (msg: string) => void
}) {
  const { theme } = useDiaTheme()
  const { user, refreshUser } = useAuth()
  const isAuthed = Boolean(user)
  const [language, setLanguage] = useState<EditorLanguage>('python')
  const [code, setCode] = useState<string>(
    SUPPORTED_LANGUAGES.find((l) => l.id === 'python')!.starter
  )
  const [stdin, setStdin] = useState<string>('')
  const [running, setRunning] = useState(false)
  const [runResult, setRunResult] = useState<CodeRunResult | null>(null)
  const [activeConsoleTab, setActiveConsoleTab] = useState<'output' | 'stdin' | 'stress' | 'profiler' | 'kernel'>('output')
  const [stressResults, setStressResults] = useState<StressCaseItem[] | null>(null)
  const [stressBusy, setStressBusy] = useState(false)
  const [profileResult, setProfileResult] = useState<ComplexityBenchmarkResult | null>(null)
  const [profileBusy, setProfileBusy] = useState(false)
  const [reviewResult, setReviewResult] = useState<{
    estimated_complexity: string
    tle_risk: string
    warnings: string[]
    optimization_tips: string[]
    review_mode: string
  } | null>(null)
  const [reviewBusy, setReviewBusy] = useState(false)
  const [editorHeight, setEditorHeight] = useState<number>(340)
  const [copied, setCopied] = useState(false)
  const [showPlainTextarea, setShowPlainTextarea] = useState(false)

  // Local OS Kernel Runner state (Native Extension Pipe + 1-Click URI Loopback)
  const [runnerToken, setRunnerToken] = useState('')
  const [kernelMode, setKernelMode] = useState<KernelConnectionMode>('none')
  const [runnerConnected, setRunnerConnected] = useState<string[]>([])
  const [connectingKernel, setConnectingKernel] = useState(false)
  const [disconnectingKernel, setDisconnectingKernel] = useState(false)
  const [showSetupGuide, setShowSetupGuide] = useState(false)
  const [osTab, setOsTab] = useState<'windows' | 'posix'>('windows')
  const [extDetectedId, setExtDetectedId] = useState<string | undefined>(undefined)
  const [copiedCmd, setCopiedCmd] = useState(false)
  const [allowCloudFallback, setAllowCloudFallback] = useState(false)

  // Detect host OS once on mount
  useEffect(() => {
    if (typeof navigator !== 'undefined') {
      const ua = navigator.userAgent.toLowerCase()
      setOsTab(ua.includes('win') ? 'windows' : 'posix')
    }
  }, [])

  // Synchronize Wandbox cloud compiler consent between authenticated profile and localStorage
  useEffect(() => {
    if (typeof user?.allow_cloud_compiler === 'boolean') {
      setAllowCloudFallback(user.allow_cloud_compiler)
      writeLocalCloudConsent(user.allow_cloud_compiler)
      return
    }
    const local = readLocalCloudConsent()
    if (local !== null) {
      setAllowCloudFallback(local)
    }
  }, [user?.allow_cloud_compiler])

  // Load saved code + auto-probe Local OS Kernel silently on mount (0 clicks when ready)
  useEffect(() => {
    const savedTok = window.localStorage.getItem(KERNEL_TOKEN_STORAGE_KEY) || ''
    if (savedTok) setRunnerToken(savedTok)

    const savedCode = window.localStorage.getItem(`dia_code_${storageKey}_${language}`)
    if (savedCode !== null) {
      setCode(savedCode)
    } else {
      const spec = SUPPORTED_LANGUAGES.find((l) => l.id === language)
      if (spec) setCode(spec.starter)
    }

    const userDisconnected = window.localStorage.getItem(KERNEL_DISCONNECTED_STORAGE_KEY) === '1'
    if (document.documentElement.dataset.diaExtensionId) {
      setExtDetectedId(document.documentElement.dataset.diaExtensionId)
    }
    if (userDisconnected) {
      setKernelMode('none')
      setRunnerConnected([])
      return
    }

    let cancelled = false
    const runProbe = async () => {
      if (window.localStorage.getItem(KERNEL_DISCONNECTED_STORAGE_KEY) === '1') return
      const st = await probeAnyLocalKernel(savedTok)
      if (cancelled) return
      setKernelMode(st.mode)
      setRunnerConnected(st.connected ? st.toolchains : [])
      if (st.extensionId) setExtDetectedId(st.extensionId)
    }
    void runProbe()

    const onCompanionReady = () => {
      void runProbe()
    }
    window.addEventListener('dia-companion-ready', onCompanionReady)
    return () => {
      cancelled = true
      window.removeEventListener('dia-companion-ready', onCompanionReady)
    }
  }, [storageKey, language])

  // Enforce guest language limits safely if user is unauthenticated
  useEffect(() => {
    if (!isAuthed && !GUEST_LANGUAGES.includes(language)) {
      setLanguage('python')
    }
  }, [isAuthed, language])

  // Receive externally loaded solution (from BlurredSolutionExplorer -> Load in Editor)
  useEffect(() => {
    if (externalCode && externalLanguage) {
      const targetLang =
        !isAuthed && !GUEST_LANGUAGES.includes(externalLanguage) ? 'python' : externalLanguage
      setLanguage(targetLang)
      if (targetLang === externalLanguage) {
        setCode(externalCode)
        window.localStorage.setItem(`dia_code_${storageKey}_${targetLang}`, externalCode)
      }
    }
  }, [externalCode, externalLanguage, storageKey, isAuthed])

  function handleCodeChange(val: string) {
    setCode(val)
    window.localStorage.setItem(`dia_code_${storageKey}_${language}`, val)
  }

  function handleResetTemplate() {
    const spec = SUPPORTED_LANGUAGES.find((l) => l.id === language)
    if (spec) {
      setCode(spec.starter)
      window.localStorage.removeItem(`dia_code_${storageKey}_${language}`)
    }
  }

  async function probeLocalRunner() {
    const st = await probeAnyLocalKernel(runnerToken)
    setKernelMode(st.mode)
    setRunnerConnected(st.connected ? st.toolchains : [])
    if (st.extensionId) setExtDetectedId(st.extensionId)
  }

  async function handleOneClickConnectKernel() {
    if (!isAuthed) {
      setActiveConsoleTab('kernel')
      return
    }
    if (kernelMode !== 'none') {
      setActiveConsoleTab('kernel')
      await probeLocalRunner()
      return
    }
    setConnectingKernel(true)
    try {
      const res = await connectLocalKernelOneClick(runnerToken)
      if (res.extensionId) setExtDetectedId(res.extensionId)
      if (res.status === 'connected') {
        setKernelMode(res.mode)
        setRunnerConnected(res.toolchains)
        if (res.token) setRunnerToken(res.token)
        setShowSetupGuide(false)
      } else {
        setKernelMode('none')
        setRunnerConnected([])
        setRunnerToken(res.token)
        setShowSetupGuide(true)
        setActiveConsoleTab('kernel')
      }
    } finally {
      setConnectingKernel(false)
    }
  }

  async function handleDisconnectKernel() {
    setDisconnectingKernel(true)
    try {
      await disconnectLocalKernel(kernelMode === 'loopback' ? runnerToken : undefined)
      setKernelMode('none')
      setRunnerConnected([])
      setRunnerToken('')
      setShowSetupGuide(false)
    } finally {
      setDisconnectingKernel(false)
    }
  }

  async function handleRun() {
    setRunning(true)
    setActiveConsoleTab('output')
    try {
      const res = await runCodeLocally({
        language,
        sourceCode: code,
        stdin,
        localRunnerToken: kernelMode === 'loopback' ? runnerToken : '',
        allowCloudFallback,
        preferNativePipe: kernelMode === 'native-pipe',
      })
      setRunResult(res)
    } finally {
      setRunning(false)
    }
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // ignore
    }
  }

  async function handleSubmitToJudge() {
    try {
      await navigator.clipboard.writeText(code)
    } catch {
      // Clipboard optional
    }

    const submitUrl = buildJudgeSubmitUrl(problemPlatform, problemUrl)
    const extInstalled = document.documentElement.dataset.diaCompanion === 'installed'

    if (extInstalled && submitUrl && submitUrl !== '#') {
      window.postMessage(
        {
          type: 'DIA_ONE_CLICK_SUBMIT_CODE',
          payload: {
            platform: (problemPlatform || '').toLowerCase(),
            language,
            sourceCode: code,
            targetUrl: submitUrl,
            autoSubmit: false,
          },
        },
        window.location.origin
      )
      onAfterJudgeSubmit?.(
        `Code copied & dispatched to ${problemPlatform || 'judge'} submit page via DIA Companion! Confirm submit there, then click "Verify Official AC".`
      )
      return
    }

    if (submitUrl && submitUrl !== '#') {
      window.open(submitUrl, '_blank', 'noopener,noreferrer')
      onAfterJudgeSubmit?.(
        `Editor solution copied & ${problemPlatform || 'judge'} submit page opened! Paste, submit, then click "Verify Official AC".`
      )
    }
  }

  function handleHeightDrag(e: React.MouseEvent) {
    e.preventDefault()
    const startY = e.clientY
    const startH = editorHeight
    const onMove = (ev: MouseEvent) => {
      setEditorHeight(Math.min(680, Math.max(200, startH + (ev.clientY - startY))))
    }
    const onUp = () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  const activeSpec = SUPPORTED_LANGUAGES.find((l) => l.id === language) || SUPPORTED_LANGUAGES[0]
  const monacoTheme =
    theme === 'rose-pine' ? 'dia-rose-pine' : theme === 'vellum' ? 'dia-vellum' : 'dia-arena'

  return (
    <MotionCard className="rounded-2xl overflow-hidden" data-testid="code-editor-workspace">
      {/* Editor Toolbar */}
      <div className="px-4 py-3 bg-[var(--dia-sub)] border-b border-[var(--dia-border-subtle)] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)] font-mono text-[11px] font-bold uppercase">
            <Code2 className="w-3.5 h-3.5" />
            <span>Code Editor</span>
          </span>

          <select
            aria-label="Programming Language"
            data-testid="editor-language-select"
            value={language}
            onChange={(e) => {
              const nextLang = e.target.value as EditorLanguage
              if (!isAuthed && !GUEST_LANGUAGES.includes(nextLang)) return
              setLanguage(nextLang)
            }}
            className="px-2.5 py-1 rounded-lg border border-[var(--dia-border)] text-xs font-mono font-semibold outline-none focus:border-[var(--dia-accent)]"
          >
            {SUPPORTED_LANGUAGES.map((lang) => {
              const guestLocked = !isAuthed && !GUEST_LANGUAGES.includes(lang.id)
              return (
                <option key={lang.id} value={lang.id} disabled={guestLocked}>
                  {guestLocked ? `${lang.label} (Sign in to unlock)` : lang.label}
                </option>
              )
            })}
          </select>

          <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded-lg bg-[var(--dia-surface-solid)] border border-[var(--dia-border-subtle)] text-[var(--dia-muted)]">
            <Cpu className="w-3 h-3 text-[var(--dia-secondary)]" />
            <span>{activeSpec.runtimeBadge}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowPlainTextarea((v) => !v)}
            title="Toggle lightweight input mode"
            className="px-2 py-1 rounded-md text-[11px] font-mono text-[var(--dia-muted)] hover:text-[var(--dia-fg)] border border-transparent hover:border-[var(--dia-border-subtle)]"
          >
            {showPlainTextarea ? 'Monaco View' : 'Plain Mode'}
          </button>

          <Button variant="ghost" size="sm" onClick={handleResetTemplate}>
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </Button>

          <Button variant="outline" size="sm" onClick={handleCopy}>
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            data-testid="connect-kernel-btn"
            disabled={connectingKernel}
            onClick={handleOneClickConnectKernel}
            className={
              kernelMode !== 'none'
                ? 'border-emerald-500/50 text-[var(--dia-secondary)] bg-emerald-500/10 hover:bg-emerald-500/15'
                : 'border-[var(--dia-border)]'
            }
          >
            {kernelMode !== 'none' ? (
              <PlugZap className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Plug className="w-3.5 h-3.5 text-[var(--dia-accent)]" />
            )}
            <span>
              {connectingKernel
                ? 'Waking Kernel...'
                : kernelMode === 'native-pipe'
                ? `Native Pipe · ${runnerConnected.length}`
                : kernelMode === 'loopback'
                ? `OS Kernel Live · ${runnerConnected.length}`
                : 'Connect Kernel'}
            </span>
          </Button>

          {kernelMode !== 'none' && (
            <Button
              variant="outline"
              size="sm"
              data-testid="disconnect-kernel-btn"
              disabled={disconnectingKernel}
              onClick={handleDisconnectKernel}
              title="Disconnect Local OS Kernel and switch back to browser runtime"
              className="border-rose-500/40 text-rose-400 hover:bg-rose-500/10 hover:border-rose-500"
            >
              <Unplug className="w-3.5 h-3.5" />
              <span>{disconnectingKernel ? 'Disconnecting...' : 'Disconnect'}</span>
            </Button>
          )}

          {problemId && (
            <Button
              variant="outline"
              size="sm"
              data-testid="review-code-btn"
              disabled={reviewBusy}
              onClick={async () => {
                setReviewBusy(true)
                setActiveConsoleTab('profiler')
                try {
                  const aiCfg = getAiEngineConfig()
                  const rev =
                    aiCfg.mode === 'local_ollama'
                      ? await runLocalCodeReview(language, code, problemUrl || storageKey, aiCfg)
                      : await post<any>(`/api/v1/problems/${problemId}/review-code`, {
                          language,
                          source_code: code,
                        })
                  setReviewResult(rev)
                } catch {
                  // Ignore gracefully if offline
                } finally {
                  setReviewBusy(false)
                }
              }}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--dia-accent)]" />
              <span>{reviewBusy ? 'Reviewing...' : 'AI Review'}</span>
            </Button>
          )}

          <Button
            variant="primary"
            size="sm"
            data-testid="run-code-btn"
            disabled={running}
            onClick={handleRun}
          >
            <Play className="w-3.5 h-3.5" />
            <span>{running ? 'Running...' : 'Run Local'}</span>
          </Button>

          {problemUrl && (
            <Button
              variant="outline"
              size="sm"
              data-testid="editor-submit-judge-btn"
              onClick={handleSubmitToJudge}
              className="border-[var(--dia-secondary)]/50 text-[var(--dia-secondary)] hover:border-[var(--dia-secondary)]"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Submit Code to {problemPlatform || 'Judge'}</span>
              <ExternalLink className="w-3 h-3" />
            </Button>
          )}
        </div>
      </div>

      {/* Editor Surface */}
      <div
        style={{ height: `${editorHeight}px` }}
        className="w-full relative bg-[var(--dia-bg)] border-b border-[var(--dia-border-subtle)]"
      >
        {showPlainTextarea ? (
          <textarea
            data-testid="code-editor-textarea"
            value={code}
            onChange={(e) => handleCodeChange(e.target.value)}
            spellCheck={false}
            className="w-full h-full p-4 font-mono text-xs leading-relaxed resize-none outline-none border-0"
          />
        ) : (
          <MonacoEditor
            height="100%"
            language={activeSpec.monacoId}
            value={code}
            theme={monacoTheme}
            beforeMount={registerCustomMonacoConfig}
            onChange={(val?: string) => handleCodeChange(val || '')}
            loading={
              <textarea
                data-testid="code-editor-textarea"
                value={code}
                onChange={(e) => handleCodeChange(e.target.value)}
                spellCheck={false}
                className="w-full h-full p-4 font-mono text-xs leading-relaxed resize-none outline-none border-0"
              />
            }
            options={{
              minimap: { enabled: false },
              fontSize: 13,
              fontFamily: 'var(--font-jetbrains-mono), ui-monospace, monospace',
              scrollBeyondLastLine: false,
              automaticLayout: true,
              tabSize: 4,
              padding: { top: 12, bottom: 12 },
            }}
          />
        )}
      </div>

      {/* Vertical Resize Handle */}
      <div
        onMouseDown={handleHeightDrag}
        title="Drag vertically to resize editor height"
        className="py-1 bg-[var(--dia-surface-solid)] border-b border-[var(--dia-border-subtle)] cursor-row-resize flex justify-center group"
      >
        <div className="w-10 h-1 rounded-full bg-[var(--dia-border-subtle)] group-hover:bg-[var(--dia-accent)] transition-colors" />
      </div>

      {/* Console / Stdin / Kernel Companion Drawer */}
      <div className="p-4 bg-[var(--dia-surface-solid)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--dia-border-subtle)] pb-2">
          <div data-tour="editor-console-tabs" className="flex flex-wrap items-center gap-1.5 text-xs font-mono">
            {(
              [
                { id: 'output', label: 'Console Output' },
                { id: 'stdin', label: 'Custom Stdin' },
                { id: 'stress', label: 'Stress Test' },
                { id: 'profiler', label: 'Big-O Profiler' },
                { id: 'kernel', label: 'User OS Kernel Bridge' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveConsoleTab(tab.id)
                  if (tab.id === 'kernel') void probeLocalRunner()
                }}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                  activeConsoleTab === tab.id
                    ? 'bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)]'
                    : 'text-[var(--dia-muted)] hover:text-[var(--dia-fg)] bg-[var(--dia-sub)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {runResult && (
            <div className="flex items-center gap-2 text-[11px] font-mono">
              <span
                className={`px-2 py-0.5 rounded font-semibold ${
                  runResult.status === 'success'
                    ? 'bg-emerald-500/15 text-[var(--dia-secondary)] border border-emerald-500/30'
                    : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                }`}
              >
                {runResult.status} · {runResult.runtimeMs}ms
              </span>
              <span className="text-[var(--dia-muted)]">{runResult.engine}</span>
            </div>
          )}
        </div>

        {activeConsoleTab === 'output' && (
          <div
            data-testid="code-runner-output"
            className="min-h-[96px] max-h-56 overflow-y-auto rounded-xl p-3 bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] font-mono text-xs"
          >
            {!runResult ? (
              <div className="flex items-center gap-2 text-[var(--dia-muted)] py-4 justify-center">
                <Terminal className="w-4 h-4 text-[var(--dia-accent)]" />
                <span>Click &ldquo;Run Local&rdquo; to execute directly on your browser CPU or Local OS Kernel.</span>
              </div>
            ) : (
              <div className="space-y-2">
                {runResult.stdout && (
                  <div>
                    <div className="text-[10px] uppercase text-[var(--dia-secondary)] mb-0.5 font-bold">
                      stdout
                    </div>
                    <pre className="whitespace-pre-wrap text-[var(--dia-fg)]">{runResult.stdout}</pre>
                  </div>
                )}
                {runResult.stderr && (
                  <div>
                    <div className="text-[10px] uppercase text-rose-400 mb-0.5 font-bold">
                      stderr
                    </div>
                    <pre className="whitespace-pre-wrap text-rose-400">{runResult.stderr}</pre>
                  </div>
                )}
                {!runResult.stdout && !runResult.stderr && (
                  <span className="text-[var(--dia-muted)]">(Program exited with empty output)</span>
                )}
              </div>
            )}
          </div>
        )}

        {activeConsoleTab === 'stdin' && (
          <textarea
            value={stdin}
            onChange={(e) => setStdin(e.target.value)}
            rows={4}
            placeholder="Provide custom standard input lines here (fed to sys.stdin / readStdin() / cin)..."
            className="w-full p-3 rounded-xl border border-[var(--dia-border)] font-mono text-xs outline-none focus:border-[var(--dia-accent)]"
          />
        )}

        {activeConsoleTab === 'stress' && (
          !isAuthed ? (
            <div className="p-4 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border)] flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-[var(--dia-fg)]">
                <Lock className="w-4 h-4 text-[var(--dia-accent)] shrink-0" />
                <span>Sign in free to unlock Adversarial Edge-Case Stress Testing across all languages.</span>
              </div>
              <div className="flex gap-2 shrink-0">
                <Button variant="primary" size="sm" href="/register">Create Free Account</Button>
                <Button variant="outline" size="sm" href="/login">Sign In</Button>
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] space-y-3 text-xs">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div className="font-semibold text-[var(--dia-fg)] inline-flex items-center gap-1.5">
                  <FlaskConical className="w-4 h-4 text-[var(--dia-accent)]" />
                  <span>Adversarial Boundary Suite (Empty, Negatives, Sorted, Duplicates)</span>
                </div>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={stressBusy}
                  onClick={async () => {
                    setStressBusy(true)
                    try {
                      const out = await runBoundaryStressSuite({
                        language,
                        sourceCode: code,
                        localRunnerToken: kernelMode === 'loopback' ? runnerToken : '',
                        allowCloudFallback,
                        preferNativePipe: kernelMode === 'native-pipe',
                      })
                      setStressResults(out)
                    } finally {
                      setStressBusy(false)
                    }
                  }}
                >
                  <span>{stressBusy ? 'Stress Testing...' : 'Run 5 Edge Cases'}</span>
                </Button>
              </div>
              {stressResults && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {stressResults.map((item) => (
                    <div
                      key={item.label}
                      className="p-2.5 rounded-lg bg-[var(--dia-surface-solid)] border border-[var(--dia-border-subtle)] font-mono space-y-1"
                    >
                      <div className="flex justify-between items-center">
                        <span className="font-bold text-[var(--dia-fg)]">{item.label}</span>
                        <span
                          className={
                            item.status === 'success' ? 'text-[var(--dia-secondary)]' : 'text-rose-400'
                          }
                        >
                          {item.status} · {item.runtimeMs}ms
                        </span>
                      </div>
                      {item.stdout && <div className="text-[11px] text-[var(--dia-muted)] truncate">out: {item.stdout}</div>}
                      {item.stderr && <div className="text-[11px] text-rose-400 truncate">err: {item.stderr}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        )}

        {activeConsoleTab === 'profiler' && (
          !isAuthed ? (
            <div className="p-4 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border)] flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-[var(--dia-fg)]">
                <Lock className="w-4 h-4 text-[var(--dia-accent)] shrink-0" />
                <span>Sign in free to benchmark empirical Big-O growth curves and TLE risk.</span>
              </div>
              <div className="flex gap-2 shrink-0">
                <Button variant="primary" size="sm" href="/register">Create Free Account</Button>
                <Button variant="outline" size="sm" href="/login">Sign In</Button>
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] space-y-3 text-xs">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div className="font-semibold text-[var(--dia-fg)] inline-flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-[var(--dia-accent)]" />
                  <span>Empirical Big-O Scaling Profiler (N = 25 → 1,200)</span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={profileBusy}
                  onClick={async () => {
                    setProfileBusy(true)
                    try {
                      const prof = await profileEmpiricalComplexity({
                        language,
                        sourceCode: code,
                        localRunnerToken: kernelMode === 'loopback' ? runnerToken : '',
                        allowCloudFallback: false,
                        preferNativePipe: kernelMode === 'native-pipe',
                      })
                      setProfileResult(prof)
                    } finally {
                      setProfileBusy(false)
                    }
                  }}
                >
                  <span>{profileBusy ? 'Benchmarking...' : 'Measure Growth Curve'}</span>
                </Button>
              </div>

              {profileResult && (
                <div className="space-y-2 font-mono">
                  <div className="flex flex-wrap gap-3 text-[11px]">
                    <span className="text-[var(--dia-secondary)] font-bold">
                      Estimated: {profileResult.estimatedClass}
                    </span>
                    <span className="text-[var(--dia-muted)]">TLE Risk: {profileResult.tleRisk}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {profileResult.points.map((pt) => (
                      <div
                        key={pt.n}
                        className="p-2 rounded-lg bg-[var(--dia-surface-solid)] border border-[var(--dia-border-subtle)]"
                      >
                        <div className="text-[10px] text-[var(--dia-muted)]">N = {pt.n}</div>
                        <div className="font-bold text-[var(--dia-fg)]">{pt.runtimeMs} ms</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {reviewResult && (
                <div className="p-3 rounded-lg bg-[var(--dia-surface-solid)] border border-[var(--dia-border)] space-y-1.5">
                  <div className="flex flex-wrap justify-between gap-2 font-mono text-[11px]">
                    <span className="font-bold text-[var(--dia-accent)]">
                      Code Quality &amp; Bottleneck Review ({reviewResult.review_mode})
                    </span>
                    <span className="text-[var(--dia-secondary)]">
                      {reviewResult.estimated_complexity} · TLE Risk: {reviewResult.tle_risk}
                    </span>
                  </div>
                  <ul className="list-disc list-inside text-[var(--dia-fg)] space-y-0.5">
                    {reviewResult.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                    {reviewResult.optimization_tips.map((t, i) => (
                      <li key={`tip-${i}`} className="text-[var(--dia-muted)]">
                        Tip: {t}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )
        )}

        {activeConsoleTab === 'kernel' && (!isAuthed ? (
          <div className="p-4 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border)] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-[var(--dia-fg)]">
              <Lock className="w-4 h-4 text-[var(--dia-accent)] shrink-0" />
              <span>Free account required to pair your Local OS Kernel (g++, rustc, javac, go) or configure cloud fallback.</span>
            </div>
            <div className="flex gap-2 shrink-0">
              <Button variant="primary" size="sm" href="/register">Create Free Account</Button>
              <Button variant="outline" size="sm" href="/login">Sign In</Button>
            </div>
          </div>
        ) : (() => {
          const originUrl =
            typeof window !== 'undefined' ? window.location.origin : 'https://dia-three-gray.vercel.app'
          const extParam = extDetectedId ? `?extId=${encodeURIComponent(extDetectedId)}` : ''
          const installCmd =
            osTab === 'windows'
              ? `irm ${originUrl}/api/kernel/install.ps1${extParam} | iex`
              : `curl -fsSL ${originUrl}/api/kernel/install.sh${extParam} | sh`

          return (
            <div className="p-4 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] space-y-3.5 text-xs">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div className="font-semibold text-[var(--dia-fg)] inline-flex items-center gap-2">
                  {kernelMode !== 'none' ? (
                    <PlugZap className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Plug className="w-4 h-4 text-[var(--dia-accent)]" />
                  )}
                  <span>User OS Kernel Bridge</span>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[var(--dia-surface-solid)] border border-[var(--dia-border-subtle)] text-[var(--dia-muted)]">
                    {kernelMode === 'native-pipe'
                      ? 'Chrome Native Messaging Pipe (Zero-Port)'
                      : kernelMode === 'loopback'
                      ? 'dia-kernel:// Loopback (127.0.0.1:47821)'
                      : 'Browser CPU / WASM Only'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant={kernelMode !== 'none' ? 'outline' : 'primary'}
                    size="sm"
                    disabled={connectingKernel}
                    onClick={handleOneClickConnectKernel}
                  >
                    {connectingKernel
                      ? 'Waking OS Kernel...'
                      : kernelMode !== 'none'
                      ? 'Refresh Kernel Status'
                      : 'Connect Local Kernel (1-Click)'}
                  </Button>

                  {kernelMode !== 'none' && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={disconnectingKernel}
                      onClick={handleDisconnectKernel}
                      className="border-rose-500/40 text-rose-400 hover:bg-rose-500/10 hover:border-rose-500"
                    >
                      <Unplug className="w-3.5 h-3.5" />
                      <span>{disconnectingKernel ? 'Disconnecting...' : 'Disconnect Kernel'}</span>
                    </Button>
                  )}
                </div>
              </div>

              {runnerConnected.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[var(--dia-secondary)] font-semibold mr-1">
                    Active OS Compilers:
                  </span>
                  {runnerConnected.map((tc) => (
                    <span
                      key={tc}
                      className="font-mono text-[10px] uppercase px-2 py-0.5 rounded bg-emerald-500/15 text-[var(--dia-secondary)] border border-emerald-500/30"
                    >
                      {tc}
                    </span>
                  ))}
                </div>
              )}

              {(showSetupGuide || kernelMode === 'none') && (
                <div
                  data-testid="kernel-setup-guide"
                  className="p-3.5 rounded-xl bg-[var(--dia-surface-solid)] border border-[var(--dia-border)] space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-[var(--dia-fg)] inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[var(--dia-accent)]" />
                      <span>
                        {showSetupGuide
                          ? 'One-Time Setup Needed (10 Seconds — Enables Permanent 1-Click Connect)'
                          : 'First-Time One-Line Setup (Optional for Native g++ / rustc / javac / go)'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 font-mono text-[11px]">
                      <button
                        type="button"
                        onClick={() => setOsTab('windows')}
                        className={`px-2 py-0.5 rounded ${
                          osTab === 'windows'
                            ? 'bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)]'
                            : 'bg-[var(--dia-sub)] text-[var(--dia-muted)]'
                        }`}
                      >
                        Windows
                      </button>
                      <button
                        type="button"
                        onClick={() => setOsTab('posix')}
                        className={`px-2 py-0.5 rounded ${
                          osTab === 'posix'
                            ? 'bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)]'
                            : 'bg-[var(--dia-sub)] text-[var(--dia-muted)]'
                        }`}
                      >
                        macOS / Linux
                      </button>
                    </div>
                  </div>

                  <p className="text-[var(--dia-muted)] leading-relaxed">
                    Run this single command once in your terminal (requires Python 3.8+, no admin rights needed). After that, clicking{' '}
                    <strong className="text-[var(--dia-fg)]">Connect Kernel</strong> anywhere in DIA auto-pairs and wakes your OS compilers in 1 click.
                  </p>

                  {extDetectedId && (
                    <div className="text-[11px] font-mono text-[var(--dia-secondary)]">
                      ✓ DIA Companion Extension detected (<code className="opacity-80">{extDetectedId}</code>) — silent port-free Native Messaging Pipe will be registered automatically!
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <code className="flex-1 min-w-[240px] px-3 py-2 rounded-lg bg-[var(--dia-bg)] border border-[var(--dia-border-subtle)] font-mono text-[11px] text-[var(--dia-fg)] overflow-x-auto select-all">
                      {installCmd}
                    </code>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(installCmd)
                          setCopiedCmd(true)
                          setTimeout(() => setCopiedCmd(false), 1800)
                        } catch {
                          // ignore
                        }
                      }}
                    >
                      {copiedCmd ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedCmd ? 'Copied!' : 'Copy Command'}</span>
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={handleOneClickConnectKernel}
                      disabled={connectingKernel}
                    >
                      <span>{connectingKernel ? 'Connecting...' : 'I Ran It — Connect Now'}</span>
                    </Button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-start gap-2 text-[var(--dia-muted)] cursor-pointer select-none max-w-xl leading-relaxed">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={allowCloudFallback}
                    onChange={(e) => {
                      const next = e.target.checked
                      setAllowCloudFallback(next)
                      writeLocalCloudConsent(next)
                      if (user) {
                        void patch('/api/v1/auth/privacy', { allow_cloud_compiler: next })
                          .then(() => refreshUser())
                          .catch(() => {})
                      }
                    }}
                  />
                  <span>
                    Allow third-party Wandbox Cloud Compiler fallback (explicit opt-in — sends code &amp; stdin externally; keep off for confidential code or pair your Local OS Kernel)
                  </span>
                </label>

                <details className="text-[11px] text-[var(--dia-muted)]">
                  <summary className="cursor-pointer hover:text-[var(--dia-fg)] font-mono">
                    Advanced: Manual Terminal Token
                  </summary>
                  <div className="mt-2 flex flex-wrap gap-2 items-center">
                    <input
                      type="password"
                      value={runnerToken}
                      onChange={(e) => {
                        setRunnerToken(e.target.value)
                        window.localStorage.setItem(KERNEL_TOKEN_STORAGE_KEY, e.target.value)
                      }}
                      placeholder="Paste X-DIA-Runner-Token..."
                      className="px-2.5 py-1 rounded-lg border border-[var(--dia-border)] font-mono text-xs min-w-[220px]"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        window.localStorage.removeItem(KERNEL_DISCONNECTED_STORAGE_KEY)
                        void probeLocalRunner()
                      }}
                    >
                      Verify Token
                    </Button>
                  </div>
                </details>
              </div>
            </div>
          )
        })())}
      </div>
    </MotionCard>
  )
}
