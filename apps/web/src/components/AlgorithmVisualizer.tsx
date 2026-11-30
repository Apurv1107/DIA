'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from './Button'
import { MotionCard } from './MotionCard'
import { post } from '@/lib/api'

export interface AudioTurn {
  speaker: 'Alex' | 'Maya' | string
  voice?: string
  text: string
  step_index: number
  audio_url?: string | null
}

export interface AudioExplainer {
  headline: string
  key_takeaway: string
  tts_engine: string
  turns: AudioTurn[]
  cached?: boolean
  visual_trace?: VisualTrace
}

interface VisualNode {
  id: string
  label: string
  parent_id?: string | null
}

interface VisualEdge {
  source: string
  target: string
  weight?: string | null
  directed?: boolean
}

interface VisualStep {
  step: number
  title: string
  narration: string
  node_states?: Record<string, string>
  active_edges?: string[]
  pointers?: Record<string, number>
  highlight_indices?: number[]
  window_range?: number[] | null
  grid_values?: string[][] | null
  active_cell?: number[] | null
  source_cells?: number[][]
  formula?: string | null
  auxiliary_state?: Record<string, unknown>
  quiz_question?: string | null
  quiz_options?: string[]
  quiz_answer?: string | null
}

export interface VisualTrace {
  visualizer_type: 'graph' | 'tree' | 'array' | 'dp_grid'
  pattern_name: string
  input_summary: string
  nodes?: VisualNode[]
  edges?: VisualEdge[]
  array_elements?: string[]
  row_labels?: string[]
  col_labels?: string[]
  steps: VisualStep[]
  provider?: string
  model?: string
  cached?: boolean
}

function getNodeColors(state?: string) {
  switch (state) {
    case 'current':
      return { fill: '#2563eb', stroke: '#1d4ed8', text: '#ffffff', pulse: true }
    case 'optimal':
      return { fill: '#10b981', stroke: '#047857', text: '#ffffff', pulse: false }
    case 'frontier':
      return { fill: '#fef3c7', stroke: '#f59e0b', text: '#92400e', pulse: false }
    case 'visited':
      return { fill: '#e0e7ff', stroke: '#6366f1', text: '#312e81', pulse: false }
    default:
      return { fill: '#f8fafc', stroke: '#94a3b8', text: '#334155', pulse: false }
  }
}

export function AlgorithmVisualizer({
  problemId,
  initialTrace = null,
  initialAudio = null,
}: {
  problemId: string
  initialTrace?: VisualTrace | null
  initialAudio?: AudioExplainer | null
}) {
  const [trace, setTrace] = useState<VisualTrace | null>(initialTrace)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [stepIdx, setStepIdx] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speedMs, setSpeedMs] = useState(1400)
  const [quizMode, setQuizMode] = useState(true)
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, string>>({})

  const [customInput, setCustomInput] = useState('')

  // Phase C: DIA Pulse 2-Speaker Synced Audio Explainer state
  const [audioExplainer, setAudioExplainer] = useState<AudioExplainer | null>(initialAudio)
  const [loadingAudio, setLoadingAudio] = useState(false)
  const [activeTurnIdx, setActiveTurnIdx] = useState<number | null>(null)
  const [audioPlaying, setAudioPlaying] = useState(false)
  const [audioRate, setAudioRate] = useState<number>(1.0)
  const audioElRef = useRef<HTMLAudioElement | null>(null)
  const playbackRunId = useRef<number>(0)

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
    setPlaying(false)
    setAudioPlaying(true)

    const turns = explainerData.turns || []
    for (let i = startTurn; i < turns.length; i++) {
      if (playbackRunId.current !== runId) break
      const turn = turns[i]
      setActiveTurnIdx(i)
      setStepIdx(turn.step_index)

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
          utter.pitch = turn.speaker === 'Alex' ? 0.95 : 1.1
          utter.onend = () => resolve()
          utter.onerror = () => resolve()
          window.speechSynthesis.speak(utter)
        } else {
          setTimeout(resolve, 2500)
        }
      })
    }

    if (playbackRunId.current === runId) {
      setAudioPlaying(false)
      setActiveTurnIdx(null)
    }
  }

  async function generateAndPlayAudio(force = false) {
    setLoadingAudio(true)
    setError('')
    try {
      const data = await post<AudioExplainer>(
        `/api/v1/problems/${problemId}/audio-explainer${force ? '?force=true' : ''}`,
        {}
      )
      if (data.visual_trace && !trace) {
        setTrace(data.visual_trace)
      }
      setAudioExplainer(data)
      setLoadingAudio(false)
      void playTurnSequence(data, 0)
    } catch (err: any) {
      setError(err.message || 'Failed to generate 2-speaker audio explainer')
      setLoadingAudio(false)
    }
  }

  useEffect(() => {
    if (initialTrace && !trace) {
      setTrace(initialTrace)
      setStepIdx(0)
    }
  }, [initialTrace])

  const steps = trace?.steps || []
  const currentStep: VisualStep | undefined = steps[Math.min(stepIdx, Math.max(0, steps.length - 1))]

  // Auto-advance timer when playing
  useEffect(() => {
    if (!playing || !trace || steps.length === 0) return

    // Pause automatically if Quiz Mode is active and current step has an unanswered quiz
    if (
      quizMode &&
      currentStep?.quiz_question &&
      Array.isArray(currentStep.quiz_options) &&
      currentStep.quiz_options.length > 0 &&
      !selectedAnswers[stepIdx]
    ) {
      setPlaying(false)
      return
    }

    if (stepIdx >= steps.length - 1) {
      setPlaying(false)
      return
    }

    const timer = setTimeout(() => {
      setStepIdx((s) => Math.min(steps.length - 1, s + 1))
    }, speedMs)
    return () => clearTimeout(timer)
  }, [playing, stepIdx, steps.length, speedMs, quizMode, currentStep, selectedAnswers, trace])

  async function runSimulation(opts?: { custom?: string; force?: boolean }) {
    setLoading(true)
    setError('')
    setPlaying(false)
    try {
      const data = await post<VisualTrace>(`/api/v1/problems/${problemId}/visualize`, {
        custom_input: opts?.custom?.trim() || null,
        force: Boolean(opts?.force),
      })
      setTrace(data)
      setStepIdx(0)
      setSelectedAnswers({})
    } catch (err: any) {
      setError(err.message || 'Failed to generate visual simulation')
    } finally {
      setLoading(false)
    }
  }

  // Compute radial coordinates for Graph nodes or layered coordinates for Tree nodes
  const nodePositions = useMemo(() => {
    const pos: Record<string, { x: number; y: number }> = {}
    const nodes = trace?.nodes || []
    if (nodes.length === 0) return pos

    const width = 620
    const height = 310

    if (trace?.visualizer_type === 'tree') {
      // Build depth levels from parent_id or edges
      const childrenMap: Record<string, string[]> = {}
      const hasParent = new Set<string>()
      nodes.forEach((n) => {
        childrenMap[n.id] = []
      })
      nodes.forEach((n) => {
        if (n.parent_id && childrenMap[n.parent_id]) {
          childrenMap[n.parent_id].push(n.id)
          hasParent.add(n.id)
        }
      })
      if (hasParent.size === 0 && Array.isArray(trace.edges)) {
        trace.edges.forEach((e) => {
          if (childrenMap[e.source] && e.source !== e.target && !hasParent.has(e.target)) {
            childrenMap[e.source].push(e.target)
            hasParent.add(e.target)
          }
        })
      }

      const roots = nodes.filter((n) => !hasParent.has(n.id)).map((n) => n.id)
      const rootId = roots[0] || nodes[0].id
      const levels: string[][] = []
      const visited = new Set<string>()
      let queue = [rootId]
      visited.add(rootId)

      while (queue.length > 0) {
        levels.push(queue)
        const nextQ: string[] = []
        for (const u of queue) {
          for (const v of childrenMap[u] || []) {
            if (!visited.has(v)) {
              visited.add(v)
              nextQ.push(v)
            }
          }
        }
        queue = nextQ
      }
      // Catch any disconnected nodes
      const leftover = nodes.filter((n) => !visited.has(n.id)).map((n) => n.id)
      if (leftover.length > 0) levels.push(leftover)

      const levelGap = Math.min(78, (height - 70) / Math.max(1, levels.length - 1))
      levels.forEach((lvl, depth) => {
        const y = 42 + depth * levelGap
        lvl.forEach((nid, i) => {
          const x = ((i + 1) * width) / (lvl.length + 1)
          pos[nid] = { x, y }
        })
      })
      return pos
    }

    // Circular / elliptical graph layout
    const cx = width / 2
    const cy = height / 2
    const rx = Math.min(220, Math.max(110, nodes.length * 32))
    const ry = 112
    nodes.forEach((n, idx) => {
      const angle = -Math.PI / 2 + (2 * Math.PI * idx) / nodes.length
      pos[n.id] = {
        x: cx + rx * Math.cos(angle),
        y: cy + ry * Math.sin(angle),
      }
    })
    return pos
  }, [trace])

  if (!trace && !loading) {
    return (
      <MotionCard className="p-6">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
          <div>
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-orange-500/15 text-[var(--dia-accent)] border border-[var(--dia-border)] font-mono text-[11px] font-bold uppercase mb-1.5">
              Interactive Visual Simulation &amp; Voice Coach
            </span>
            <h2 className="text-lg font-extrabold">
              Play the Algorithm Step-by-Step &amp; Listen Easy On-the-Go
            </h2>
            <p className="text-xs text-[var(--dia-muted)] mt-0.5 max-w-xl leading-relaxed">
              Launches a fun interactive Graph, Tree, Sliding-Window Array, or 2D DP Grid state machine synchronized with easy everyday-English voice coaching and active-recall checkpoints.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              disabled={loadingAudio}
              onClick={() => generateAndPlayAudio(false)}
            >
              {loadingAudio ? 'Synthesizing Voices...' : '🎧 90s Audio + Visual Walkthrough'}
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={() => runSimulation()}
            >
              Launch Interactive Simulator
            </Button>
          </div>
        </div>
        {error && (
          <p className="mt-3 text-xs text-red-400 bg-red-500/10 p-2 rounded border border-red-500/30">
            {error}
          </p>
        )}
      </MotionCard>
    )
  }

  if (loading) {
    return (
      <MotionCard className="p-8 text-center">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-orange-500 mx-auto mb-3"></div>
        <p className="text-sm font-bold">
          Building Interactive Simulation State Machine...
        </p>
        <p className="text-xs text-[var(--dia-muted)] mt-1">
          Computing node/pointer transitions, auxiliary data structures, and active-recall checkpoints.
        </p>
      </MotionCard>
    )
  }

  if (!trace || !currentStep) return null

  const activeEdgesSet = new Set(currentStep.active_edges || [])
  const auxEntries = Object.entries(currentStep.auxiliary_state || {})
  const chosenQuizAnswer = selectedAnswers[stepIdx]

  return (
    <div
      data-testid="algorithm-visualizer"
      className="dia-motion-card rounded-xl overflow-hidden"
    >
      {/* Top Header */}
      <div className="bg-[#121010] text-zinc-100 border-b border-orange-500/30 px-5 py-3.5 flex flex-wrap justify-between items-center gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-orange-600 text-white font-mono text-[11px] font-bold uppercase tracking-wide">
              {trace.visualizer_type.replace('_', ' ')} Simulator
            </span>
            <span className="text-xs text-orange-200 font-semibold">{trace.pattern_name}</span>
          </div>
          <p className="text-xs text-zinc-400 font-mono mt-1">Input: {trace.input_summary}</p>
        </div>

        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer select-none mr-2">
            <input
              type="checkbox"
              checked={quizMode}
              onChange={(e) => setQuizMode(e.target.checked)}
              className="rounded"
            />
            Quiz Checkpoints
          </label>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => runSimulation({ force: true })}
            className="text-orange-300 hover:bg-orange-500/15 hover:text-white text-xs"
          >
            Regenerate
          </Button>
        </div>
      </div>

      {/* Step Narration Banner */}
      <div className="px-5 py-3.5 bg-[var(--dia-sub)] border-b border-[var(--dia-border-subtle)]">
        <div className="flex flex-wrap justify-between items-center gap-2 mb-1">
          <span className="text-xs font-mono font-bold uppercase text-[var(--dia-accent)]">
            Step {stepIdx + 1} of {steps.length} — {currentStep.title}
          </span>
          {currentStep.formula && (
            <span className="px-2.5 py-0.5 rounded bg-black/25 border border-[var(--dia-border)] font-mono text-xs text-[var(--dia-accent)] font-semibold">
              {currentStep.formula}
            </span>
          )}
        </div>
        <p className="text-sm leading-relaxed">{currentStep.narration}</p>
      </div>

      {/* Phase C: DIA Pulse — Easy On-the-Go 2-Speaker Synced Audio Bar */}
      <div
        data-testid="dia-pulse-audio"
        className="px-5 py-3.5 bg-[#111514] text-zinc-100 border-b border-emerald-500/30"
      >
        {!audioExplainer ? (
          <div className="flex flex-wrap justify-between items-center gap-2">
            <div>
              <span className="text-xs font-bold text-emerald-400">
                🎧 DIA Pulse — Easy On-the-Go Voice Coach
              </span>
              <p className="text-[11px] text-zinc-300">
                Listen to Alex &amp; Maya explain the intuition in ~75s plain English while the diagram animates automatically.
              </p>
            </div>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={loadingAudio}
              onClick={() => generateAndPlayAudio(false)}
              className="bg-emerald-600 hover:bg-emerald-500 border-emerald-500/40"
            >
              {loadingAudio ? 'Synthesizing Neural Voices...' : 'Generate & Play Audio'}
            </Button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-mono text-[10px] font-bold uppercase">
                    DIA Pulse · {audioExplainer.tts_engine === 'edge-tts-neural' ? 'Neural TTS' : 'Voice'}
                  </span>
                  <span className="text-xs font-bold text-emerald-200">
                    {audioExplainer.headline}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-300 mt-0.5">
                  {audioExplainer.key_takeaway}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {[1.0, 1.25, 1.5].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setAudioRate(r)}
                    className={`px-1.5 py-0.5 rounded text-[11px] font-mono font-semibold ${
                      audioRate === r
                        ? 'bg-emerald-600 text-white'
                        : 'text-emerald-300 hover:bg-emerald-900/50'
                    }`}
                  >
                    {r}x
                  </button>
                ))}
                {audioPlaying ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={stopAudioPlayback}
                    className="border-red-500/40 text-red-300 hover:bg-red-950/50"
                  >
                    &#9209; Stop Audio
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => playTurnSequence(audioExplainer, 0)}
                    className="bg-emerald-600 hover:bg-emerald-500 border-emerald-500/40"
                  >
                    &#9654; Play Dialogue
                  </Button>
                )}
              </div>
            </div>

            {/* Clickable Synced Transcript Pills */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
              {audioExplainer.turns.map((turn, tIdx) => {
                const isSpeaking = activeTurnIdx === tIdx
                return (
                  <button
                    key={tIdx}
                    type="button"
                    onClick={() => playTurnSequence(audioExplainer, tIdx)}
                    className={`text-left p-2.5 rounded-lg border text-xs transition-all ${
                      isSpeaking
                        ? 'bg-zinc-900 border-emerald-400 ring-2 ring-emerald-400/50 shadow-sm'
                        : 'bg-zinc-900/70 border-zinc-700 hover:border-emerald-500/50'
                    }`}
                  >
                    <div className="flex justify-between items-center mb-0.5">
                      <span
                        className={`font-bold text-[11px] ${
                          turn.speaker === 'Alex' ? 'text-orange-400' : 'text-emerald-400'
                        }`}
                      >
                        {turn.speaker === 'Alex' ? 'Alex (Candidate)' : 'Maya (Mentor)'}
                      </span>
                      <span className="text-[10px] font-mono text-zinc-400">
                        &rarr; Step {turn.step_index + 1}
                      </span>
                    </div>
                    <p className="text-zinc-200 leading-snug">{turn.text}</p>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* Main Visual Canvas */}
      <div className="p-5 bg-slate-50/60">
        {/* 1. GRAPH or TREE SVG CANVAS */}
        {(trace.visualizer_type === 'graph' || trace.visualizer_type === 'tree') && (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 620 310"
              className="w-full max-w-[620px] h-[290px] mx-auto bg-white rounded-lg border border-slate-200"
            >
              <defs>
                <marker
                  id="sim-arrow"
                  viewBox="0 0 10 10"
                  refX="26"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#64748b" />
                </marker>
                <marker
                  id="sim-arrow-active"
                  viewBox="0 0 10 10"
                  refX="26"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#2563eb" />
                </marker>
              </defs>

              {/* Edges */}
              {(trace.edges || []).map((edge, idx) => {
                const p1 = nodePositions[edge.source]
                const p2 = nodePositions[edge.target]
                if (!p1 || !p2) return null
                const isActive =
                  activeEdgesSet.has(`${edge.source}->${edge.target}`) ||
                  (!edge.directed && activeEdgesSet.has(`${edge.target}->${edge.source}`))
                const midX = (p1.x + p2.x) / 2
                const midY = (p1.y + p2.y) / 2

                return (
                  <g key={`edge-${idx}`}>
                    <line
                      x1={p1.x}
                      y1={p1.y}
                      x2={p2.x}
                      y2={p2.y}
                      stroke={isActive ? '#2563eb' : '#cbd5e1'}
                      strokeWidth={isActive ? 3.5 : 2}
                      markerEnd={
                        edge.directed || trace.visualizer_type === 'tree'
                          ? isActive
                            ? 'url(#sim-arrow-active)'
                            : 'url(#sim-arrow)'
                          : undefined
                      }
                    />
                    {edge.weight != null && edge.weight !== '' && (
                      <g transform={`translate(${midX}, ${midY})`}>
                        <rect
                          x="-12"
                          y="-9"
                          width="24"
                          height="18"
                          rx="4"
                          fill="#ffffff"
                          stroke={isActive ? '#2563eb' : '#cbd5e1'}
                        />
                        <text
                          textAnchor="middle"
                          dy="4"
                          fontSize="10"
                          fontWeight="600"
                          fill={isActive ? '#1d4ed8' : '#475569'}
                        >
                          {edge.weight}
                        </text>
                      </g>
                    )}
                  </g>
                )
              })}

              {/* Nodes */}
              {(trace.nodes || []).map((node) => {
                const p = nodePositions[node.id]
                if (!p) return null
                const st = currentStep.node_states?.[node.id]
                const colors = getNodeColors(st)

                return (
                  <g key={node.id} transform={`translate(${p.x}, ${p.y})`}>
                    {colors.pulse && (
                      <circle
                        r="26"
                        fill="none"
                        stroke="#60a5fa"
                        strokeWidth="3"
                        opacity="0.65"
                      />
                    )}
                    <circle
                      r="20"
                      fill={colors.fill}
                      stroke={colors.stroke}
                      strokeWidth="2.5"
                    />
                    <text
                      textAnchor="middle"
                      dy="4"
                      fontSize="12"
                      fontWeight="700"
                      fill={colors.text}
                    >
                      {node.label}
                    </text>
                  </g>
                )
              })}
            </svg>

            {/* Legend */}
            <div className="flex flex-wrap justify-center gap-4 mt-2.5 text-[11px] text-slate-600">
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 rounded-full bg-slate-100 border border-slate-400 inline-block"></span>
                Unvisited
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 rounded-full bg-amber-100 border border-amber-500 inline-block"></span>
                Frontier / Queue
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 rounded-full bg-blue-600 inline-block"></span>
                Current Active
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 rounded-full bg-indigo-100 border border-indigo-500 inline-block"></span>
                Visited
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block"></span>
                Optimal / Result
              </span>
            </div>
          </div>
        )}

        {/* 2. ARRAY / TWO-POINTER / SLIDING WINDOW STRIP */}
        {trace.visualizer_type === 'array' && (
          <div className="py-4 overflow-x-auto">
            <div className="flex justify-center items-start gap-2 min-w-max px-4">
              {(trace.array_elements || []).map((val, idx) => {
                const isHighlighted = (currentStep.highlight_indices || []).includes(idx)
                const win = currentStep.window_range
                const inWindow =
                  Array.isArray(win) && win.length === 2 && idx >= win[0] && idx <= win[1]
                const matchingPointers = Object.entries(currentStep.pointers || {})
                  .filter(([, pIdx]) => pIdx === idx)
                  .map(([pName]) => pName)

                return (
                  <div key={idx} className="flex flex-col items-center">
                    <span className="text-[10px] font-mono text-slate-400 mb-1">[{idx}]</span>
                    <div
                      className={`w-14 h-14 rounded-lg flex items-center justify-center font-mono text-sm font-bold border-2 transition-all ${
                        isHighlighted
                          ? 'bg-blue-600 text-white border-blue-700 scale-105 shadow-md'
                          : inWindow
                          ? 'bg-amber-100 text-amber-950 border-amber-400'
                          : 'bg-white text-slate-800 border-slate-300'
                      }`}
                    >
                      {val}
                    </div>
                    <div className="min-h-[26px] mt-1.5 flex flex-wrap justify-center gap-1">
                      {matchingPointers.map((pName) => (
                        <span
                          key={pName}
                          className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold font-mono"
                        >
                          &uarr; {pName}
                        </span>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* 3. 2D DP TABLE / MATRIX VISUALIZER */}
        {trace.visualizer_type === 'dp_grid' && Array.isArray(currentStep.grid_values) && (
          <div className="overflow-x-auto py-2">
            <table className="mx-auto border-collapse bg-white rounded-lg overflow-hidden shadow-sm">
              {Array.isArray(trace.col_labels) && trace.col_labels.length > 0 && (
                <thead>
                  <tr>
                    <th className="px-3 py-1.5 text-xs font-mono text-slate-400 border border-slate-200 bg-slate-50">
                      dp
                    </th>
                    {trace.col_labels.map((cl, ci) => (
                      <th
                        key={ci}
                        className="px-3 py-1.5 text-xs font-mono font-semibold text-slate-600 border border-slate-200 bg-slate-50"
                      >
                        {cl}
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
              <tbody>
                {currentStep.grid_values.map((row, rIdx) => (
                  <tr key={rIdx}>
                    {Array.isArray(trace.row_labels) && trace.row_labels.length > rIdx && (
                      <th className="px-3 py-1.5 text-xs font-mono font-semibold text-slate-600 border border-slate-200 bg-slate-50">
                        {trace.row_labels[rIdx]}
                      </th>
                    )}
                    {row.map((cellVal, cIdx) => {
                      const isActive =
                        Array.isArray(currentStep.active_cell) &&
                        currentStep.active_cell[0] === rIdx &&
                        currentStep.active_cell[1] === cIdx
                      const isSource = (currentStep.source_cells || []).some(
                        (sc) => sc[0] === rIdx && sc[1] === cIdx
                      )
                      return (
                        <td
                          key={cIdx}
                          className={`w-12 h-11 text-center font-mono text-xs border transition-colors ${
                            isActive
                              ? 'bg-blue-600 text-white font-bold border-blue-700'
                              : isSource
                              ? 'bg-amber-100 text-amber-950 font-semibold border-amber-400'
                              : 'text-slate-700 border-slate-200'
                          }`}
                        >
                          {cellVal}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Auxiliary State Inspector */}
        {auxEntries.length > 0 && (
          <div className="mt-4 p-3 bg-white rounded-lg border border-slate-200">
            <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1.5">
              Live Auxiliary Data Structures
            </span>
            <div className="flex flex-wrap gap-2">
              {auxEntries.map(([k, v]) => (
                <div
                  key={k}
                  className="px-2.5 py-1 rounded bg-slate-100 border border-slate-200 text-xs font-mono text-slate-800"
                >
                  <span className="font-semibold text-indigo-700">{k}:</span>{' '}
                  {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Active Recall Quiz Checkpoint */}
        {quizMode &&
          currentStep.quiz_question &&
          Array.isArray(currentStep.quiz_options) &&
          currentStep.quiz_options.length > 0 && (
            <div className="mt-4 p-4 rounded-lg bg-amber-50 border border-amber-200 space-y-2.5">
              <div className="text-xs font-bold uppercase text-amber-900">
                Active Recall Checkpoint
              </div>
              <p className="text-sm font-medium text-gray-900">{currentStep.quiz_question}</p>
              <div className="flex flex-wrap gap-2">
                {currentStep.quiz_options.map((opt, oi) => {
                  const isPicked = chosenQuizAnswer === opt
                  const isCorrect = opt === currentStep.quiz_answer
                  let btnStyle = 'bg-white text-gray-800 border-amber-300 hover:bg-amber-100'
                  if (chosenQuizAnswer) {
                    if (isCorrect) btnStyle = 'bg-emerald-600 text-white border-emerald-700'
                    else if (isPicked) btnStyle = 'bg-red-600 text-white border-red-700'
                  }
                  return (
                    <button
                      key={oi}
                      type="button"
                      onClick={() => setSelectedAnswers((prev) => ({ ...prev, [stepIdx]: opt }))}
                      className={`px-3 py-1.5 rounded-md border text-xs font-semibold transition-colors ${btnStyle}`}
                    >
                      {opt}
                    </button>
                  )
                })}
              </div>
              {chosenQuizAnswer && (
                <p
                  className={`text-xs font-semibold ${
                    chosenQuizAnswer === currentStep.quiz_answer
                      ? 'text-emerald-800'
                      : 'text-amber-900'
                  }`}
                >
                  {chosenQuizAnswer === currentStep.quiz_answer
                    ? '✓ Spot on! Click Next or Play to continue.'
                    : `Not quite — expected: "${currentStep.quiz_answer}".`}
                </p>
              )}
            </div>
          )}
      </div>

      {/* Playback Scrubber & Controls */}
      <div className="px-5 py-3.5 bg-white border-t border-slate-200 space-y-3">
        {/* Clickable Timeline Dots */}
        <div className="flex items-center gap-1.5">
          {steps.map((s, idx) => (
            <button
              key={idx}
              type="button"
              title={`Step ${idx + 1}: ${s.title}`}
              onClick={() => {
                setPlaying(false)
                setStepIdx(idx)
              }}
              className={`h-2 flex-1 rounded-full transition-all ${
                idx === stepIdx
                  ? 'bg-indigo-600'
                  : idx < stepIdx
                  ? 'bg-indigo-300 hover:bg-indigo-400'
                  : 'bg-slate-200 hover:bg-slate-300'
              }`}
            />
          ))}
        </div>

        <div className="flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={stepIdx === 0}
              onClick={() => {
                setPlaying(false)
                setStepIdx(0)
              }}
            >
              &#9198; Reset
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={stepIdx === 0}
              onClick={() => {
                setPlaying(false)
                setStepIdx((s) => Math.max(0, s - 1))
              }}
            >
              &larr; Prev
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                if (stepIdx >= steps.length - 1) {
                  setStepIdx(0)
                  setPlaying(true)
                } else {
                  setPlaying((p) => !p)
                }
              }}
              className="bg-indigo-600 hover:bg-indigo-700 min-w-[84px]"
            >
              {playing ? 'Pause' : stepIdx >= steps.length - 1 ? 'Replay' : 'Play'}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={stepIdx >= steps.length - 1}
              onClick={() => {
                setPlaying(false)
                setStepIdx((s) => Math.min(steps.length - 1, s + 1))
              }}
            >
              Next &rarr;
            </Button>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-gray-600">
            <span>Speed:</span>
            {[
              { label: '0.5x', ms: 2400 },
              { label: '1x', ms: 1400 },
              { label: '2x', ms: 700 },
            ].map((sp) => (
              <button
                key={sp.label}
                type="button"
                onClick={() => setSpeedMs(sp.ms)}
                className={`px-2 py-0.5 rounded font-medium ${
                  speedMs === sp.ms
                    ? 'bg-indigo-100 text-indigo-800 font-bold'
                    : 'hover:bg-gray-100'
                }`}
              >
                {sp.label}
              </button>
            ))}
          </div>
        </div>

        {/* Custom Input Playground */}
        <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            name="custom_simulation_input"
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            placeholder="Try your own test input (e.g., nums = [3, 2, 4], target = 6 or custom graph edges)..."
            className="flex-1 px-3 py-1.5 border border-slate-300 rounded-md text-xs font-mono focus:ring-2 focus:ring-indigo-500 outline-none"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!customInput.trim() || loading}
            onClick={() => runSimulation({ custom: customInput })}
            className="border-indigo-300 text-indigo-700 hover:bg-indigo-50 shrink-0"
          >
            Simulate Custom Input
          </Button>
        </div>

        {error && (
          <p className="text-xs text-red-400 bg-red-500/10 p-2 rounded border border-red-500/30">
            {error}
          </p>
        )}
      </div>

      {/* Floating On-the-Go Pocket Audio Mini-Player while speaking */}
      {audioPlaying && audioExplainer && activeTurnIdx !== null && audioExplainer.turns[activeTurnIdx] && (
        <div className="fixed bottom-4 right-4 left-4 md:left-auto md:max-w-md z-50 rounded-2xl bg-[#121010]/95 backdrop-blur-lg border border-orange-500/45 shadow-2xl p-3.5 text-zinc-100 flex items-center justify-between gap-3">
          <div className="text-xs min-w-0">
            <div className="font-mono font-bold text-orange-400 text-[11px]">
              🎧 ON-THE-GO VOICE · {audioExplainer.turns[activeTurnIdx].speaker} (Step {stepIdx + 1}/{steps.length})
            </div>
            <p className="text-zinc-200 truncate mt-0.5">
              {audioExplainer.turns[activeTurnIdx].text}
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={stopAudioPlayback}
            className="shrink-0 border-orange-500/40 text-orange-200 hover:bg-orange-500/20"
          >
            Stop
          </Button>
        </div>
      )}
    </div>
  )
}
