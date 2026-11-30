'use client'

import { useEffect, useRef, useState } from 'react'
import { Button } from './Button'
import { MotionCard } from './MotionCard'
import { post } from '@/lib/api'
import type { AudioExplainer, VisualTrace } from './AlgorithmVisualizer'
import { Headphones, Play, RefreshCw, Square } from 'lucide-react'

function isClientDialogueResolved(turns?: Array<{ speaker?: string; text?: string }>) {
  if (!Array.isArray(turns) || turns.length < 2) return false
  const last = turns[turns.length - 1]
  const text = (last?.text || '').trim()
  if (!text || text.endsWith('?')) return false
  if (last?.speaker === 'Alex' && text.includes('?')) return false
  return true
}

export function AudioCoachPanel({
  problemId,
  audioExplainer,
  onAudioLoaded,
  currentStepIdx,
  totalSteps,
  onSelectStep,
  onPauseVisualAutoplay,
}: {
  problemId: string
  audioExplainer: AudioExplainer | null
  onAudioLoaded: (audio: AudioExplainer, traceFromAudio?: VisualTrace) => void
  currentStepIdx: number
  totalSteps: number
  onSelectStep: (stepIndex: number) => void
  onPauseVisualAutoplay?: () => void
}) {
  const [loadingAudio, setLoadingAudio] = useState(false)
  const [error, setError] = useState('')
  const [activeTurnIdx, setActiveTurnIdx] = useState<number | null>(null)
  const [audioPlaying, setAudioPlaying] = useState(false)
  const [audioRate, setAudioRate] = useState<number>(1.0)
  const [transcriptHeight, setTranscriptHeight] = useState<number>(320)

  const audioElRef = useRef<HTMLAudioElement | null>(null)
  const playbackRunId = useRef<number>(0)
  const autoHealedRef = useRef<boolean>(false)

  useEffect(() => {
    return () => {
      playbackRunId.current += 1
      if (audioElRef.current) {
        audioElRef.current.pause()
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
    }
  }, [])

  // Auto-heal any legacy cached dialogue that ended mid-way on a question ('?')
  useEffect(() => {
    if (
      audioExplainer &&
      !autoHealedRef.current &&
      !loadingAudio &&
      !isClientDialogueResolved(audioExplainer.turns)
    ) {
      autoHealedRef.current = true
      void generateAudio(true, false)
    }
  }, [audioExplainer])

  function stopAudioPlayback() {
    playbackRunId.current += 1
    setAudioPlaying(false)
    setActiveTurnIdx(null)
    if (audioElRef.current) {
      audioElRef.current.pause()
      audioElRef.current = null
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
  }

  async function playTurnSequence(explainerData: AudioExplainer, startTurn = 0) {
    stopAudioPlayback()
    const runId = playbackRunId.current
    onPauseVisualAutoplay?.()
    setAudioPlaying(true)

    const turns = explainerData.turns || []
    for (let i = startTurn; i < turns.length; i++) {
      if (playbackRunId.current !== runId) break
      const turn = turns[i]
      setActiveTurnIdx(i)
      onSelectStep(turn.step_index)

      await new Promise<void>((resolve) => {
        if (turn.audio_url) {
          const audio = new Audio(turn.audio_url)
          audio.playbackRate = audioRate
          audioElRef.current = audio
          audio.onended = () => resolve()
          audio.onerror = () => resolve()
          audio.play().catch(() => resolve())
        } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          const utter = new SpeechSynthesisUtterance(turn.text)
          utter.rate = audioRate
          utter.pitch = turn.speaker === 'Alex' ? 0.95 : 1.08
          utter.onend = () => resolve()
          utter.onerror = () => resolve()
          window.speechSynthesis.speak(utter)
        } else {
          setTimeout(resolve, 2400)
        }
      })
    }

    if (playbackRunId.current === runId) {
      setAudioPlaying(false)
      setActiveTurnIdx(null)
    }
  }

  async function generateAudio(force = false, autoPlay = true) {
    setLoadingAudio(true)
    setError('')
    try {
      const data = await post<AudioExplainer>(
        `/api/v1/problems/${problemId}/audio-explainer${force ? '?force=true' : ''}`,
        {}
      )
      onAudioLoaded(data, data.visual_trace)
      setLoadingAudio(false)
      if (autoPlay) {
        void playTurnSequence(data, 0)
      }
    } catch (err: any) {
      setError(err.message || 'Failed to generate 2-speaker voice coach dialogue')
      setLoadingAudio(false)
    }
  }

  function handleTranscriptResizeMouseDown(e: React.MouseEvent) {
    e.preventDefault()
    const startY = e.clientY
    const startH = transcriptHeight

    const onMove = (ev: MouseEvent) => {
      const next = Math.min(620, Math.max(200, startH + (ev.clientY - startY)))
      setTranscriptHeight(next)
    }
    const onUp = () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  return (
    <MotionCard data-testid="dia-pulse-audio" className="rounded-2xl overflow-hidden">
      {/* Studio Header */}
      <div className="px-5 py-3.5 bg-[var(--dia-sub)] border-b border-[var(--dia-border-subtle)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-mono text-[11px] font-semibold uppercase tracking-wide">
            DIA Pulse · {audioExplainer?.tts_engine === 'edge-tts-neural' ? 'Neural TTS' : 'Voice Coach'}
          </span>
          {audioPlaying && (
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              Speaking
            </span>
          )}
        </div>

        {audioExplainer && (
          <button
            type="button"
            disabled={loadingAudio}
            onClick={() => generateAudio(true, true)}
            className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--dia-muted)] hover:text-[var(--dia-accent)] transition-colors disabled:opacity-50"
          >
            <RefreshCw className="w-3 h-3" />
            <span>{loadingAudio ? 'Refreshing...' : 'Regenerate'}</span>
          </button>
        )}
      </div>

      <div className="p-5 space-y-4">
        {!audioExplainer ? (
          <div className="space-y-3">
            <div>
              <h3 className="text-base font-bold text-[var(--dia-fg)]">
                Interactive 2-Speaker Voice Coach
              </h3>
              <p className="text-xs text-[var(--dia-muted)] mt-1 leading-relaxed">
                Listen to Alex (Candidate) &amp; Maya (Mentor) walk from brute-force instinct to full optimal resolution — synced directly to the visual simulator without cluttering the stage.
              </p>
            </div>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={loadingAudio}
              onClick={() => generateAudio(false, true)}
              className="w-full"
            >
              <Headphones className="w-3.5 h-3.5" />
              <span>{loadingAudio ? 'Synthesizing Neural Voices...' : '90s Audio + Visual Walkthrough'}</span>
            </Button>
          </div>
        ) : (
          <>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-[var(--dia-fg)] leading-snug">
                {audioExplainer.headline}
              </h3>
              <p className="text-xs text-[var(--dia-muted)] leading-relaxed">
                {audioExplainer.key_takeaway}
              </p>
            </div>

            {/* Playback & Speed Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)]">
              <div className="flex items-center gap-1">
                <span className="text-[11px] font-mono text-[var(--dia-muted)] mr-1">Pace:</span>
                {[1.0, 1.25, 1.5].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setAudioRate(r)}
                    className={`px-2 py-0.5 rounded text-[11px] font-mono font-semibold transition-colors ${
                      audioRate === r
                        ? 'bg-emerald-600 text-white'
                        : 'text-[var(--dia-muted)] hover:text-[var(--dia-fg)]'
                    }`}
                  >
                    {r}x
                  </button>
                ))}
              </div>

              {audioPlaying ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={stopAudioPlayback}
                  className="border-rose-500/40 text-rose-400 hover:border-rose-400"
                >
                  <Square className="w-3 h-3" />
                  <span>Stop Audio</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => playTurnSequence(audioExplainer, 0)}
                >
                  <Play className="w-3 h-3" />
                  <span>Play Dialogue</span>
                </Button>
              )}
            </div>

            {/* Interactive Synced Conversation Thread (Vertically Resizable!) */}
            <div>
              <div className="flex items-center justify-between text-[11px] font-mono text-[var(--dia-muted)] mb-2">
                <span>Click any turn to speak &amp; sync simulator</span>
                <span>{audioExplainer.turns.length} turns · Complete Arc</span>
              </div>

              <div
                style={{ maxHeight: `${transcriptHeight}px` }}
                className="space-y-2 overflow-y-auto pr-1"
              >
                {audioExplainer.turns.map((turn, tIdx) => {
                  const isSpeaking = activeTurnIdx === tIdx
                  const isSyncedStep = turn.step_index === currentStepIdx
                  const isMaya = turn.speaker === 'Maya'

                  return (
                    <button
                      key={tIdx}
                      type="button"
                      onClick={() => {
                        onSelectStep(turn.step_index)
                        void playTurnSequence(audioExplainer, tIdx)
                      }}
                      className={`w-full text-left p-3 rounded-xl border text-xs transition-all ${
                        isSpeaking
                          ? 'bg-emerald-500/10 border-emerald-400 ring-1 ring-emerald-400/50'
                          : isSyncedStep
                            ? 'bg-[var(--dia-sub)] border-[var(--dia-accent)]/60'
                            : 'bg-[var(--dia-sub)] border-[var(--dia-border-subtle)] hover:border-[var(--dia-accent)]/50'
                      }`}
                    >
                      <div className="flex justify-between items-center gap-2 mb-1">
                        <span
                          className={`font-semibold text-[11px] font-mono ${
                            isMaya ? 'text-emerald-400' : 'text-[var(--dia-accent)]'
                          }`}
                        >
                          {turn.speaker === 'Alex' ? 'Alex (Candidate)' : 'Maya (Mentor)'}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--dia-surface-solid)] border border-[var(--dia-border-subtle)] text-[var(--dia-muted)]">
                          &rarr; Step {turn.step_index + 1}
                        </span>
                      </div>
                      <p className="text-[var(--dia-fg)] leading-relaxed">{turn.text}</p>
                    </button>
                  )
                })}
              </div>

              {/* Vertical Drag Handle for Transcript Height */}
              <div
                onMouseDown={handleTranscriptResizeMouseDown}
                title="Drag up or down to resize voice transcript height"
                className="mt-2 py-1 cursor-row-resize flex items-center justify-center group"
              >
                <div className="w-10 h-1 rounded-full bg-[var(--dia-border-subtle)] group-hover:bg-[var(--dia-accent)] transition-colors" />
              </div>
            </div>
          </>
        )}

        {error && (
          <p className="text-xs text-rose-400 bg-rose-500/10 p-2.5 rounded-lg border border-rose-500/30">
            {error}
          </p>
        )}
      </div>

      {/* Floating On-the-Go Pocket Mini-Player while speaking */}
      {audioPlaying &&
        audioExplainer &&
        activeTurnIdx !== null &&
        audioExplainer.turns[activeTurnIdx] && (
          <div className="fixed bottom-4 right-4 left-4 md:left-auto md:max-w-md z-50 rounded-2xl bg-[var(--dia-surface-solid)] border border-[var(--dia-border)] shadow-2xl p-3.5 text-[var(--dia-fg)] flex items-center justify-between gap-3">
            <div className="text-xs min-w-0">
              <div className="inline-flex items-center gap-1.5 font-mono font-bold text-[var(--dia-secondary)] text-[11px]">
                <Headphones className="w-3.5 h-3.5" />
                <span>DIA PULSE · {audioExplainer.turns[activeTurnIdx].speaker} (Step {currentStepIdx + 1}{totalSteps > 0 ? `/${totalSteps}` : ''})</span>
              </div>
              <p className="text-[var(--dia-fg)] truncate mt-0.5">
                {audioExplainer.turns[activeTurnIdx].text}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={stopAudioPlayback}
              className="shrink-0 border-emerald-500/40 text-emerald-200 hover:bg-emerald-500/20"
            >
              Stop
            </Button>
          </div>
        )}
    </MotionCard>
  )
}
