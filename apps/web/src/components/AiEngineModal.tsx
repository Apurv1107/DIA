'use client'

import { useEffect, useState } from 'react'
import {
  AiEngineConfig,
  AiEngineMode,
  BYOK_PROVIDER_DEFAULTS,
  ByokProvider,
  DEFAULT_AI_ENGINE_CONFIG,
  fetchCloudProvidersStatus,
  fetchLocalLlmModels,
  getAiEngineConfig,
  LocalLlmBackend,
  LocalLlmDiscovery,
  saveAiEngineConfig,
} from '@/lib/aiEngine'
import { Button } from './Button'
import {
  CheckCircle2,
  Cloud,
  Cpu,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  Server,
  X,
} from 'lucide-react'

interface AiEngineModalProps {
  isOpen: boolean
  onClose: () => void
}

export function AiEngineModal({ isOpen, onClose }: AiEngineModalProps) {
  const [config, setConfig] = useState<AiEngineConfig>(DEFAULT_AI_ENGINE_CONFIG)
  const [localDiscovery, setLocalDiscovery] = useState<LocalLlmDiscovery | null>(null)
  const [scanningLocal, setScanningLocal] = useState(false)
  const [cloudSlots, setCloudSlots] = useState<{
    available_count: number
    total_count: number
    slots: Array<{
      provider: string
      model: string
      tier: string
      available: boolean
      cooldown_remaining_sec: number
    }>
  } | null>(null)
  const [showKey, setShowKey] = useState(false)

  async function scanLocal() {
    setScanningLocal(true)
    try {
      const res = await fetchLocalLlmModels()
      setLocalDiscovery(res)
      if (!config.localModel) {
        const backend = config.localBackend
        const firstModel =
          res.backends[backend]?.models?.[0] ||
          res.backends.ollama?.models?.[0] ||
          res.backends.lmstudio?.models?.[0]
        if (firstModel) {
          const detectedBackend: LocalLlmBackend =
            res.backends[backend]?.models?.length > 0
              ? backend
              : res.backends.ollama?.models?.length > 0
              ? 'ollama'
              : 'lmstudio'
          setConfig((prev) => ({
            ...prev,
            localBackend: detectedBackend,
            localModel: prev.localModel || firstModel,
          }))
        }
      }
    } finally {
      setScanningLocal(false)
    }
  }

  useEffect(() => {
    if (!isOpen) return
    const loaded = getAiEngineConfig()
    setConfig(loaded)
    void scanLocal()
    void fetchCloudProvidersStatus().then((status) => {
      if (status) setCloudSlots(status)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen])

  if (!isOpen) return null

  const activeLocalModels =
    localDiscovery?.backends?.[config.localBackend]?.models || []
  const byokMeta = BYOK_PROVIDER_DEFAULTS[config.byokProvider]

  function handleSave() {
    saveAiEngineConfig(config)
    onClose()
  }

  function handleModeSelect(mode: AiEngineMode) {
    setConfig((prev) => ({ ...prev, mode }))
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="AI Engine Configuration"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-[var(--dia-border)] bg-[var(--dia-surface)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--dia-border-subtle)]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)]">
              <Cpu className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--dia-fg)]">
                AI Reasoning Engine
              </h2>
              <p className="text-xs text-[var(--dia-muted)]">
                Switch seamlessly between DIA Cloud Pool, your local Ollama / LM Studio, or your own API key.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Engine settings"
            className="p-1.5 rounded-lg text-[var(--dia-muted)] hover:text-[var(--dia-fg)] hover:bg-[var(--dia-sub)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Mode Selector Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              data-testid="ai-mode-cloud"
              onClick={() => handleModeSelect('cloud')}
              className={`text-left p-3 rounded-xl border transition-all ${
                config.mode === 'cloud'
                  ? 'border-[var(--dia-accent)] bg-[var(--dia-sub)] ring-1 ring-[var(--dia-accent)]'
                  : 'border-[var(--dia-border)] hover:border-[var(--dia-accent)]/50'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <Cloud className="w-4 h-4 text-[var(--dia-accent)]" />
                {config.mode === 'cloud' && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[var(--dia-accent)]" />
                )}
              </div>
              <div className="text-xs font-bold text-[var(--dia-fg)]">DIA Cloud Pool</div>
              <div className="text-[11px] text-[var(--dia-muted)] mt-0.5">
                Auto-failover + global problem cache
              </div>
            </button>

            <button
              type="button"
              data-testid="ai-mode-local"
              onClick={() => handleModeSelect('local_ollama')}
              className={`text-left p-3 rounded-xl border transition-all ${
                config.mode === 'local_ollama'
                  ? 'border-[var(--dia-accent)] bg-[var(--dia-sub)] ring-1 ring-[var(--dia-accent)]'
                  : 'border-[var(--dia-border)] hover:border-[var(--dia-accent)]/50'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <Server className="w-4 h-4 text-emerald-400" />
                {config.mode === 'local_ollama' && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[var(--dia-accent)]" />
                )}
              </div>
              <div className="text-xs font-bold text-[var(--dia-fg)]">Local LLM</div>
              <div className="text-[11px] text-[var(--dia-muted)] mt-0.5">
                Ollama / LM Studio · Zero quota
              </div>
            </button>

            <button
              type="button"
              data-testid="ai-mode-byok"
              onClick={() => handleModeSelect('byok')}
              className={`text-left p-3 rounded-xl border transition-all ${
                config.mode === 'byok'
                  ? 'border-[var(--dia-accent)] bg-[var(--dia-sub)] ring-1 ring-[var(--dia-accent)]'
                  : 'border-[var(--dia-border)] hover:border-[var(--dia-accent)]/50'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <KeyRound className="w-4 h-4 text-amber-400" />
                {config.mode === 'byok' && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[var(--dia-accent)]" />
                )}
              </div>
              <div className="text-xs font-bold text-[var(--dia-fg)]">Bring Your Own Key</div>
              <div className="text-[11px] text-[var(--dia-muted)] mt-0.5">
                Browser-only · Never stored on server
              </div>
            </button>
          </div>

          {/* Cloud Pool Details */}
          {config.mode === 'cloud' && (
            <div className="p-4 rounded-xl border border-[var(--dia-border)] bg-[var(--dia-sub)] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold uppercase text-[var(--dia-fg)]">
                  Multi-Provider Failover Pool
                </span>
                {cloudSlots && (
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400">
                    {cloudSlots.available_count}/{cloudSlots.total_count} slots ready
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--dia-muted)]">
                DIA automatically checks our shared problem cache first, and rotates across configured Groq, Gemini, Cerebras, Mistral, and OpenRouter models on rate limits.
              </p>
              {cloudSlots && cloudSlots.slots.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                  {cloudSlots.slots.map((s) => (
                    <div
                      key={`${s.provider}:${s.model}`}
                      className="flex items-center justify-between text-[11px] font-mono px-2.5 py-1.5 rounded-lg border border-[var(--dia-border-subtle)] bg-[var(--dia-surface)]"
                    >
                      <span className="truncate text-[var(--dia-fg)]" title={`${s.provider}:${s.model}`}>
                        {s.provider}:{s.model}
                      </span>
                      <span
                        className={
                          s.available ? 'text-emerald-400 shrink-0 ml-2' : 'text-amber-400 shrink-0 ml-2'
                        }
                      >
                        {s.available ? 'Ready' : `${s.cooldown_remaining_sec}s`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Local LLM Details */}
          {config.mode === 'local_ollama' && (
            <div className="p-4 rounded-xl border border-[var(--dia-border)] bg-[var(--dia-sub)] space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-mono font-bold uppercase text-[var(--dia-fg)]">
                    Local Model Bridge (127.0.0.1:47821)
                  </div>
                  <div className="text-[11px] text-[var(--dia-muted)]">
                    Runs prompts locally via Ollama (11434) or LM Studio (1234) and syncs structured results to your workspace.
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={scanningLocal}
                  onClick={() => void scanLocal()}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${scanningLocal ? 'animate-spin' : ''}`} />
                  <span>{scanningLocal ? 'Scanning...' : 'Scan Local'}</span>
                </Button>
              </div>

              <div className="text-[11px] p-2.5 rounded-lg border border-[var(--dia-border-subtle)] bg-[var(--dia-surface)] text-[var(--dia-muted)] space-y-1">
                <div className="font-mono font-semibold text-[var(--dia-fg)]">Quick Setup:</div>
                <ol className="list-decimal list-inside space-y-0.5">
                  <li>
                    Install Ollama and pull a model (e.g.{' '}
                    <code className="font-mono text-[var(--dia-fg)]">ollama pull qwen2.5-coder:7b</code>), or start LM Studio on port <code className="font-mono">1234</code>.
                  </li>
                  <li>
                    Start/pair DIA&apos;s local runner (<code className="font-mono text-[var(--dia-fg)]">python apps/runner/dia_local_runner.py</code> or click <strong>Connect Kernel</strong> in Code Editor).
                  </li>
                  <li>
                    Click <strong>Scan Local</strong> above, pick <code className="font-mono text-[var(--dia-fg)]">qwen2.5-coder:7b</code>, then <strong>Save Engine Settings</strong>.
                  </li>
                </ol>
              </div>

              {localDiscovery && !localDiscovery.runnerOnline && (
                <div className="text-xs p-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-200">
                  {localDiscovery.error} Run{' '}
                  <code className="font-mono bg-black/30 px-1 rounded">
                    python apps/runner/dia_local_runner.py
                  </code>{' '}
                  or click <strong>Connect Kernel</strong> inside the Code Editor.
                </div>
              )}

              {localDiscovery && localDiscovery.runnerOnline && !localDiscovery.runnerPaired && (
                <div className="text-xs p-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-200">
                  Local Kernel is online on port 47821, but your browser session is not paired yet. Open Code Editor and click <strong>Connect Kernel</strong>.
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfig((p) => ({ ...p, localBackend: 'ollama', localModel: '' }))}
                  className={`px-3 py-2 rounded-lg border text-xs font-mono font-semibold text-left ${
                    config.localBackend === 'ollama'
                      ? 'border-[var(--dia-accent)] bg-[var(--dia-surface)] text-[var(--dia-fg)]'
                      : 'border-[var(--dia-border-subtle)] text-[var(--dia-muted)]'
                  }`}
                >
                  Ollama · {localDiscovery?.backends.ollama.available ? `${localDiscovery.backends.ollama.models.length} models` : 'Not detected'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfig((p) => ({ ...p, localBackend: 'lmstudio', localModel: '' }))}
                  className={`px-3 py-2 rounded-lg border text-xs font-mono font-semibold text-left ${
                    config.localBackend === 'lmstudio'
                      ? 'border-[var(--dia-accent)] bg-[var(--dia-surface)] text-[var(--dia-fg)]'
                      : 'border-[var(--dia-border-subtle)] text-[var(--dia-muted)]'
                  }`}
                >
                  LM Studio · {localDiscovery?.backends.lmstudio.available ? `${localDiscovery.backends.lmstudio.models.length} models` : 'Not detected'}
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-mono uppercase text-[var(--dia-muted)]">
                  Model Name
                </label>
                {activeLocalModels.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-1.5">
                    {activeLocalModels.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setConfig((p) => ({ ...p, localModel: m }))}
                        className={`text-[11px] font-mono px-2 py-1 rounded-md border ${
                          config.localModel === m
                            ? 'border-[var(--dia-accent)] bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)]'
                            : 'border-[var(--dia-border)] bg-[var(--dia-surface)] text-[var(--dia-muted)] hover:text-[var(--dia-fg)]'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}
                <input
                  type="text"
                  value={config.localModel}
                  onChange={(e) => setConfig((p) => ({ ...p, localModel: e.target.value }))}
                  placeholder="e.g. qwen2.5-coder:7b or deepseek-r1:8b"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--dia-border)] bg-[var(--dia-surface)] text-xs font-mono text-[var(--dia-fg)]"
                />
              </div>
            </div>
          )}

          {/* BYOK Details */}
          {config.mode === 'byok' && (
            <div className="p-4 rounded-xl border border-[var(--dia-border)] bg-[var(--dia-sub)] space-y-3">
              <p className="text-xs text-[var(--dia-muted)]">
                Your API key is kept exclusively in your browser&apos;s{' '}
                <code className="font-mono">localStorage</code> and sent only with direct AI requests over HTTPS. DIA never writes user keys to disk, database tables, or logs.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-mono uppercase text-[var(--dia-muted)] mb-1">
                    Provider
                  </label>
                  <select
                    value={config.byokProvider}
                    onChange={(e) =>
                      setConfig((p) => ({
                        ...p,
                        byokProvider: e.target.value as ByokProvider,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[var(--dia-border)] bg-[var(--dia-surface)] text-xs font-mono text-[var(--dia-fg)]"
                  >
                    {(Object.keys(BYOK_PROVIDER_DEFAULTS) as ByokProvider[]).map((k) => (
                      <option key={k} value={k}>
                        {BYOK_PROVIDER_DEFAULTS[k].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-mono uppercase text-[var(--dia-muted)] mb-1">
                    Model Override (Optional)
                  </label>
                  <input
                    type="text"
                    value={config.byokModel}
                    onChange={(e) => setConfig((p) => ({ ...p, byokModel: e.target.value }))}
                    placeholder={byokMeta.placeholderModel}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--dia-border)] bg-[var(--dia-surface)] text-xs font-mono text-[var(--dia-fg)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase text-[var(--dia-muted)] mb-1">
                  API Key
                </label>
                <div className="relative">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={config.byokKey}
                    onChange={(e) => setConfig((p) => ({ ...p, byokKey: e.target.value }))}
                    placeholder={byokMeta.hint}
                    autoComplete="off"
                    className="w-full pr-10 px-3 py-2 rounded-lg border border-[var(--dia-border)] bg-[var(--dia-surface)] text-xs font-mono text-[var(--dia-fg)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    aria-label={showKey ? 'Hide API key' : 'Show API key'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--dia-muted)] hover:text-[var(--dia-fg)]"
                  >
                    {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between px-5 py-3.5 border-t border-[var(--dia-border-subtle)] bg-[var(--dia-sub)]">
          <button
            type="button"
            onClick={() => {
              setConfig(DEFAULT_AI_ENGINE_CONFIG)
              saveAiEngineConfig(DEFAULT_AI_ENGINE_CONFIG)
              onClose()
            }}
            className="text-xs font-mono text-[var(--dia-muted)] hover:text-[var(--dia-fg)]"
          >
            Reset to Cloud Pool
          </button>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" data-testid="save-ai-engine-btn" onClick={handleSave}>
              Save Engine Settings
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
