'use client'

import { useEffect, useMemo, useState } from 'react'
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

export interface VisualStep {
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
      return { fill: '#ea580c', stroke: '#fdba74', text: '#ffffff', pulse: true }
    case 'optimal':
      return { fill: '#059669', stroke: '#6ee7b7', text: '#ffffff', pulse: false }
    case 'frontier':
      return { fill: '#78350f', stroke: '#f59e0b', text: '#fef3c7', pulse: false }
    case 'visited':
      return { fill: '#27272a', stroke: '#f97316', text: '#fed7aa', pulse: false }
    default:
      return { fill: '#18181f', stroke: '#52525b', text: '#e4e4e7', pulse: false }
  }
}

export function AlgorithmVisualizer({
  problemId,
  trace: controlledTrace,
  onTraceLoaded,
  stepIdx: controlledStepIdx,
  onStepIdxChange,
  externalPauseSignal = 0,
  readOnlyLocal = false,
}: {
  problemId: string
  trace?: VisualTrace | null
  onTraceLoaded?: (trace: VisualTrace) => void
  stepIdx?: number
  onStepIdxChange?: (idx: number) => void
  externalPauseSignal?: number
  readOnlyLocal?: boolean
}) {
  const [internalTrace, setInternalTrace] = useState<VisualTrace | null>(controlledTrace || null)
  const [internalStepIdx, setInternalStepIdx] = useState(0)

  const trace = controlledTrace !== undefined ? controlledTrace : internalTrace
  const stepIdx = controlledStepIdx !== undefined ? controlledStepIdx : internalStepIdx

  function updateTrace(next: VisualTrace) {
    setInternalTrace(next)
    onTraceLoaded?.(next)
  }

  function updateStepIdx(nextOrUpdater: number | ((prev: number) => number)) {
    const resolved =
      typeof nextOrUpdater === 'function' ? nextOrUpdater(stepIdx) : nextOrUpdater
    setInternalStepIdx(resolved)
    onStepIdxChange?.(resolved)
  }

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [playing, setPlaying] = useState(false)
  const [speedMs, setSpeedMs] = useState(1400)
  const [quizMode, setQuizMode] = useState(true)
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, string>>({})
  const [customInput, setCustomInput] = useState('')

  // Interactive element inspection & resizable canvas height
  const [inspectedItem, setInspectedItem] = useState<string | null>(null)
  const [stageMinHeight, setStageMinHeight] = useState<number>(250)

  useEffect(() => {
    if (externalPauseSignal > 0) {
      setPlaying(false)
    }
  }, [externalPauseSignal])

  const steps = trace?.steps || []
  const clampedStepIdx = Math.min(stepIdx, Math.max(0, steps.length - 1))
  const currentStep: VisualStep | undefined = steps[clampedStepIdx]

  useEffect(() => {
    if (!playing || !trace || steps.length === 0) return

    if (
      quizMode &&
      currentStep?.quiz_question &&
      Array.isArray(currentStep.quiz_options) &&
      currentStep.quiz_options.length > 0 &&
      !selectedAnswers[clampedStepIdx]
    ) {
      setPlaying(false)
      return
    }

    if (clampedStepIdx >= steps.length - 1) {
      setPlaying(false)
      return
    }

    const timer = setTimeout(() => {
      updateStepIdx((s) => Math.min(steps.length - 1, s + 1))
    }, speedMs)
    return () => clearTimeout(timer)
  }, [playing, clampedStepIdx, steps.length, speedMs, quizMode, currentStep, selectedAnswers, trace])

  async function runSimulation(opts?: { custom?: string; force?: boolean }) {
    setLoading(true)
    setError('')
    setPlaying(false)
    setInspectedItem(null)
    try {
      const data = await post<VisualTrace>(`/api/v1/problems/${problemId}/visualize`, {
        custom_input: opts?.custom?.trim() || null,
        force: Boolean(opts?.force),
      })
      updateTrace(data)
      updateStepIdx(0)
      setSelectedAnswers({})
    } catch (err: any) {
      setError(err.message || 'Failed to generate visual simulation')
    } finally {
      setLoading(false)
    }
  }

  function handleCanvasResizeMouseDown(e: React.MouseEvent) {
    e.preventDefault()
    const startY = e.clientY
    const startH = stageMinHeight
    const onMove = (ev: MouseEvent) => {
      const next = Math.min(620, Math.max(180, startH + (ev.clientY - startY)))
      setStageMinHeight(next)
    }
    const onUp = () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  // Compute radial coordinates for Graph nodes or layered coordinates for Tree nodes
  const nodePositions = useMemo(() => {
    const pos: Record<string, { x: number; y: number }> = {}
    const nodes = trace?.nodes || []
    if (nodes.length === 0) return pos

    const width = 660
    const height = 310

    if (trace?.visualizer_type === 'tree') {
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

    const cx = width / 2
    const cy = height / 2
    const rx = Math.min(235, Math.max(115, nodes.length * 32))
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
      <MotionCard className="p-6 rounded-2xl">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
          <div>
            <span className="inline-block px-2.5 py-0.5 rounded-md bg-orange-500/15 text-[var(--dia-accent)] border border-[var(--dia-border)] font-mono text-[11px] font-semibold uppercase mb-1.5">
              Interactive Visual Simulation Stage
            </span>
            <h2 className="text-lg font-bold text-[var(--dia-fg)]">
              Simulate Array, Graph, Tree, or DP States Step-by-Step
            </h2>
            <p className="text-xs text-[var(--dia-muted)] mt-1 max-w-xl leading-relaxed">
              Click cells &amp; nodes to inspect live state transitions, test custom inputs, and resize the simulation canvas to fit your screen.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Button type="button" variant="primary" onClick={() => runSimulation()}>
              Launch Interactive Simulator
            </Button>
          </div>
        </div>
        {error && (
          <p className="mt-3 text-xs text-rose-400 bg-rose-500/10 p-2.5 rounded-lg border border-rose-500/30">
            {error}
          </p>
        )}
      </MotionCard>
    )
  }

  if (loading) {
    return (
      <MotionCard className="p-8 text-center rounded-2xl">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-orange-500 mx-auto mb-3" />
        <p className="text-sm font-bold text-[var(--dia-fg)]">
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
  const chosenQuizAnswer = selectedAnswers[clampedStepIdx]

  return (
    <MotionCard
      data-testid="algorithm-visualizer"
      className="rounded-2xl overflow-hidden"
    >
      {/* Top Stage Header */}
      <div className="px-5 py-3.5 bg-[var(--dia-sub)] border-b border-[var(--dia-border-subtle)] flex flex-wrap justify-between items-center gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-md bg-orange-600 text-white font-mono text-[11px] font-semibold uppercase tracking-wide">
              {trace.visualizer_type.replace('_', ' ')} Simulator
            </span>
            <span className="text-xs text-[var(--dia-fg)] font-semibold">
              {trace.pattern_name}
            </span>
          </div>
          <p className="text-xs text-[var(--dia-muted)] font-mono mt-1">
            Input: {trace.input_summary}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Quick Canvas Height Presets */}
          <div className="hidden sm:inline-flex items-center rounded-lg border border-[var(--dia-border-subtle)] bg-[var(--dia-surface-solid)] p-0.5 text-[11px] font-mono">
            {[
              { label: 'Compact', h: 190 },
              { label: 'Comfort', h: 260 },
              { label: 'Tall', h: 390 },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setStageMinHeight(preset.h)}
                className={`px-2 py-0.5 rounded transition-colors ${
                  Math.abs(stageMinHeight - preset.h) < 35
                    ? 'bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)] font-semibold'
                    : 'text-[var(--dia-muted)] hover:text-[var(--dia-fg)]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-1.5 text-xs text-[var(--dia-muted)] cursor-pointer select-none px-2">
            <input
              type="checkbox"
              checked={quizMode}
              onChange={(e) => setQuizMode(e.target.checked)}
              className="rounded accent-orange-600"
            />
            Quiz Checkpoints
          </label>
          {!readOnlyLocal && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => runSimulation({ force: true })}
              className="text-xs"
            >
              Regenerate
            </Button>
          )}
        </div>
      </div>

      {/* Step Narration Banner */}
      <div className="px-5 py-3.5 bg-[var(--dia-surface-solid)] border-b border-[var(--dia-border-subtle)]">
        <div className="flex flex-wrap justify-between items-center gap-2 mb-1">
          <span className="text-xs font-mono font-bold uppercase text-[var(--dia-accent)]">
            Step {clampedStepIdx + 1} of {steps.length} — {currentStep.title}
          </span>
          {currentStep.formula && (
            <span className="px-2.5 py-0.5 rounded-md bg-[var(--dia-sub)] border border-[var(--dia-border)] font-mono text-xs text-[var(--dia-accent)] font-semibold">
              {currentStep.formula}
            </span>
          )}
        </div>
        <p className="text-sm text-[var(--dia-fg)] leading-relaxed">{currentStep.narration}</p>
      </div>

      {/* Dedicated Resizable Interactive Simulation Canvas (ZERO white/slate-50 boxes!) */}
      <div
        style={{ minHeight: `${stageMinHeight}px` }}
        className="p-5 bg-[var(--dia-sub)] flex flex-col justify-center transition-[min-height] duration-75"
      >
        {/* 1. GRAPH or TREE SVG CANVAS */}
        {(trace.visualizer_type === 'graph' || trace.visualizer_type === 'tree') && (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 660 310"
              style={{ height: `${Math.max(250, stageMinHeight - 36)}px` }}
              className="w-full max-w-[780px] mx-auto bg-[#111117] rounded-xl border border-[var(--dia-border-subtle)]"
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
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#71717a" />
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
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#f97316" />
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
                      stroke={isActive ? '#f97316' : '#3f3f46'}
                      strokeWidth={isActive ? 3.2 : 1.8}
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
                          x="-13"
                          y="-9"
                          width="26"
                          height="18"
                          rx="4"
                          fill="#18181f"
                          stroke={isActive ? '#f97316' : '#52525b'}
                        />
                        <text
                          textAnchor="middle"
                          dy="4"
                          fontSize="10"
                          fontWeight="600"
                          fill={isActive ? '#fdba74' : '#d4d4d8'}
                        >
                          {edge.weight}
                        </text>
                      </g>
                    )}
                  </g>
                )
              })}

              {/* Interactive Clickable Nodes */}
              {(trace.nodes || []).map((node) => {
                const p = nodePositions[node.id]
                if (!p) return null
                const st = currentStep.node_states?.[node.id]
                const colors = getNodeColors(st)

                return (
                  <g
                    key={node.id}
                    transform={`translate(${p.x}, ${p.y})`}
                    className="cursor-pointer"
                    onClick={() =>
                      setInspectedItem(
                        `Node "${node.label}" (id: ${node.id}) — State at Step ${clampedStepIdx + 1}: ${
                          st || 'unvisited'
                        }`
                      )
                    }
                  >
                    {colors.pulse && (
                      <circle
                        r="26"
                        fill="none"
                        stroke="#fb923c"
                        strokeWidth="2.5"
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
            <div className="flex flex-wrap justify-center gap-4 mt-3 text-[11px] font-mono text-[var(--dia-muted)]">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-zinc-800 border border-zinc-500 inline-block" />
                Unvisited
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-900 border border-amber-500 inline-block" />
                Frontier
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-orange-600 inline-block" />
                Current Active
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-zinc-800 border border-orange-500 inline-block" />
                Visited
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" />
                Optimal
              </span>
            </div>
          </div>
        )}

        {/* 2. INTERACTIVE ARRAY / TWO-POINTER / SLIDING WINDOW STAGE */}
        {trace.visualizer_type === 'array' && (
          <div className="py-4 overflow-x-auto">
            <div className="flex justify-center items-start gap-2.5 min-w-max px-4">
              {(trace.array_elements || []).map((val, idx) => {
                const isHighlighted = (currentStep.highlight_indices || []).includes(idx)
                const win = currentStep.window_range
                const inWindow =
                  Array.isArray(win) && win.length === 2 && idx >= win[0] && idx <= win[1]
                const matchingPointers = Object.entries(currentStep.pointers || {})
                  .filter(([, pIdx]) => pIdx === idx)
                  .map(([pName]) => pName)

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      const ptrInfo =
                        matchingPointers.length > 0
                          ? ` · Pointers: ${matchingPointers.join(', ')}`
                          : ''
                      const stateInfo = isHighlighted
                        ? 'Active / Highlighted'
                        : inWindow
                          ? `Inside Window [${win?.[0]}..${win?.[1]}]`
                          : 'Idle'
                      setInspectedItem(
                        `Index [${idx}] = ${val} — ${stateInfo}${ptrInfo}`
                      )
                    }}
                    className="flex flex-col items-center group focus:outline-none"
                  >
                    <span className="text-[11px] font-mono text-[var(--dia-muted)] group-hover:text-[var(--dia-accent)] mb-1.5 transition-colors">
                      [{idx}]
                    </span>
                    <div
                      className={`w-14 h-14 sm:w-16 sm:h-16 rounded-xl flex items-center justify-center font-mono text-base font-bold border-2 transition-all duration-200 ${
                        isHighlighted
                          ? 'bg-orange-600 text-white border-orange-400 -translate-y-1 shadow-lg shadow-orange-600/25'
                          : inWindow
                            ? 'bg-amber-500/15 text-amber-400 border-amber-500/50'
                            : 'bg-[var(--dia-surface-solid)] text-[var(--dia-fg)] border-[var(--dia-border-subtle)] group-hover:border-[var(--dia-accent)]/60'
                      }`}
                    >
                      {val}
                    </div>
                    <div className="min-h-[26px] mt-1.5 flex flex-wrap justify-center gap-1">
                      {matchingPointers.map((pName) => (
                        <span
                          key={pName}
                          className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-bold font-mono"
                        >
                          &uarr; {pName}
                        </span>
                      ))}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* 3. INTERACTIVE 2D DP TABLE / MATRIX VISUALIZER */}
        {trace.visualizer_type === 'dp_grid' && Array.isArray(currentStep.grid_values) && (
          <div className="overflow-x-auto py-2">
            <table className="mx-auto border-collapse bg-[var(--dia-surface-solid)] rounded-xl overflow-hidden border border-[var(--dia-border-subtle)]">
              {Array.isArray(trace.col_labels) && trace.col_labels.length > 0 && (
                <thead>
                  <tr>
                    <th className="px-3 py-2 text-xs font-mono text-[var(--dia-accent)] border border-[var(--dia-border-subtle)] bg-[var(--dia-sub)]">
                      dp
                    </th>
                    {trace.col_labels.map((cl, ci) => (
                      <th
                        key={ci}
                        className="px-3 py-2 text-xs font-mono font-semibold text-[var(--dia-muted)] border border-[var(--dia-border-subtle)] bg-[var(--dia-sub)]"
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
                      <th className="px-3 py-2 text-xs font-mono font-semibold text-[var(--dia-muted)] border border-[var(--dia-border-subtle)] bg-[var(--dia-sub)]">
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
                          onClick={() =>
                            setInspectedItem(
                              `Cell dp[${rIdx}][${cIdx}] = ${cellVal} — ${
                                isActive
                                  ? 'Currently Computing'
                                  : isSource
                                    ? 'Transition Dependency'
                                    : 'Stored Subproblem'
                              }`
                            )
                          }
                          className={`w-12 h-11 text-center font-mono text-xs border cursor-pointer transition-colors ${
                            isActive
                              ? 'bg-orange-600 text-white font-bold border-orange-400'
                              : isSource
                                ? 'bg-amber-500/20 text-amber-400 font-semibold border-amber-500/50'
                                : 'text-[var(--dia-fg)] border-[var(--dia-border-subtle)] hover:border-[var(--dia-accent)]/50'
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

        {/* Interactive Cell / Node Inspector Pill */}
        {inspectedItem && (
          <div className="mt-3 px-3.5 py-2 rounded-xl bg-[var(--dia-surface-solid)] border border-[var(--dia-border)] flex items-center justify-between gap-2 text-xs font-mono">
            <span className="text-[var(--dia-fg)]">
              <strong className="text-[var(--dia-accent)]">INSPECTOR:</strong> {inspectedItem}
            </span>
            <button
              type="button"
              onClick={() => setInspectedItem(null)}
              className="text-[var(--dia-muted)] hover:text-[var(--dia-fg)]"
            >
              &#10005;
            </button>
          </div>
        )}

        {/* Harmonized Live Auxiliary Data Structures (Dark/Vellum native — ZERO white pills!) */}
        {auxEntries.length > 0 && (
          <div className="mt-4 p-3.5 bg-[var(--dia-surface-solid)] rounded-xl border border-[var(--dia-border-subtle)]">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--dia-muted)] block mb-2">
              Live Auxiliary Data Structures
            </span>
            <div className="flex flex-wrap gap-2">
              {auxEntries.map(([k, v]) => (
                <div
                  key={k}
                  className="px-3 py-1 rounded-lg bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] text-xs font-mono text-[var(--dia-fg)]"
                >
                  <span className="font-semibold text-[var(--dia-accent)]">{k}:</span>{' '}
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
            <div className="mt-4 p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2.5">
              <div className="text-xs font-mono font-bold uppercase text-amber-400">
                Active Recall Checkpoint
              </div>
              <p className="text-sm font-medium text-[var(--dia-fg)]">
                {currentStep.quiz_question}
              </p>
              <div className="flex flex-wrap gap-2">
                {currentStep.quiz_options.map((opt, oi) => {
                  const isPicked = chosenQuizAnswer === opt
                  const isCorrect = opt === currentStep.quiz_answer
                  let btnStyle =
                    'bg-[var(--dia-surface-solid)] text-[var(--dia-fg)] border-[var(--dia-border-subtle)] hover:border-amber-400'
                  if (chosenQuizAnswer) {
                    if (isCorrect)
                      btnStyle = 'bg-emerald-600 text-white border-emerald-500'
                    else if (isPicked)
                      btnStyle = 'bg-rose-600 text-white border-rose-500'
                  }
                  return (
                    <button
                      key={oi}
                      type="button"
                      onClick={() =>
                        setSelectedAnswers((prev) => ({ ...prev, [clampedStepIdx]: opt }))
                      }
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${btnStyle}`}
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
                      ? 'text-emerald-400'
                      : 'text-amber-400'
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

      {/* Drag-to-Resize Canvas Height Bar */}
      <div
        onMouseDown={handleCanvasResizeMouseDown}
        title="Drag up or down to resize simulation stage height"
        className="py-1.5 bg-[var(--dia-surface-solid)] border-t border-[var(--dia-border-subtle)] cursor-row-resize flex items-center justify-center gap-2 group select-none"
      >
        <div className="w-12 h-1 rounded-full bg-[var(--dia-border-subtle)] group-hover:bg-[var(--dia-accent)] transition-colors" />
      </div>

      {/* Playback Scrubber & Custom Input Controls */}
      <div className="px-5 py-3.5 bg-[var(--dia-surface-solid)] border-t border-[var(--dia-border-subtle)] space-y-3">
        {/* Clickable Timeline Segments */}
        <div className="flex items-center gap-1.5">
          {steps.map((s, idx) => (
            <button
              key={idx}
              type="button"
              title={`Step ${idx + 1}: ${s.title}`}
              onClick={() => {
                setPlaying(false)
                updateStepIdx(idx)
              }}
              className={`h-2 flex-1 rounded-full transition-all ${
                idx === clampedStepIdx
                  ? 'bg-[var(--dia-accent-strong)]'
                  : idx < clampedStepIdx
                    ? 'bg-[var(--dia-accent)]/45 hover:bg-[var(--dia-accent)]/70'
                    : 'bg-[var(--dia-sub)] border border-[var(--dia-border-subtle)] hover:border-[var(--dia-accent)]'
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
              disabled={clampedStepIdx === 0}
              onClick={() => {
                setPlaying(false)
                updateStepIdx(0)
              }}
            >
              &#9198; Reset
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={clampedStepIdx === 0}
              onClick={() => {
                setPlaying(false)
                updateStepIdx((s) => Math.max(0, s - 1))
              }}
            >
              &larr; Prev
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                if (clampedStepIdx >= steps.length - 1) {
                  updateStepIdx(0)
                  setPlaying(true)
                } else {
                  setPlaying((p) => !p)
                }
              }}
              className="min-w-[84px]"
            >
              {playing ? 'Pause' : clampedStepIdx >= steps.length - 1 ? 'Replay' : 'Play'}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={clampedStepIdx >= steps.length - 1}
              onClick={() => {
                setPlaying(false)
                updateStepIdx((s) => Math.min(steps.length - 1, s + 1))
              }}
            >
              Next &rarr;
            </Button>
          </div>

          <div className="flex items-center gap-1.5 text-xs font-mono text-[var(--dia-muted)]">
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
                className={`px-2 py-0.5 rounded-md font-semibold transition-colors ${
                  speedMs === sp.ms
                    ? 'bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)]'
                    : 'bg-[var(--dia-sub)] text-[var(--dia-muted)] hover:text-[var(--dia-fg)]'
                }`}
              >
                {sp.label}
              </button>
            ))}
          </div>
        </div>

        {/* Custom Input Playground */}
        {!readOnlyLocal && (
          <div className="pt-2.5 border-t border-[var(--dia-border-subtle)] flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              name="custom_simulation_input"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder="Try your own test input (e.g., nums = [3, 2, 4], target = 6 or custom graph edges)..."
              className="flex-1 px-3 py-1.5 border border-[var(--dia-border)] rounded-lg text-xs font-mono outline-none focus:border-[var(--dia-accent)]"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!customInput.trim() || loading}
              onClick={() => runSimulation({ custom: customInput })}
              className="shrink-0"
            >
              Simulate Custom Input
            </Button>
          </div>
        )}

        {error && (
          <p className="text-xs text-rose-400 bg-rose-500/10 p-2 rounded-lg border border-rose-500/30">
            {error}
          </p>
        )}
      </div>
    </MotionCard>
  )
}
