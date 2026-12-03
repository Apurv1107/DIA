'use client'

import { useMemo, useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { MotionCard } from '@/components/MotionCard'
import { Button } from '@/components/Button'
import { AlgorithmVisualizer, VisualStep, VisualTrace } from '@/components/AlgorithmVisualizer'
import { useAuth } from '@/hooks/useAuth'
import { Cpu, GitBranch, Grid3X3, LayoutDashboard, Lock, Network, PlusCircle, Sparkles } from 'lucide-react'

type EngineTab = 'array' | 'graph' | 'tree' | 'dp_grid'

function buildTwoPointersTrace(rawArr: string, rawTarget: string): VisualTrace {
  const nums = rawArr
    .split(/[\s,]+/)
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n))
    .slice(0, 12)
  const arr = nums.length >= 2 ? nums : [2, 7, 11, 15, 20]
  const sorted = [...arr].sort((a, b) => a - b)
  const target = Number.isFinite(Number(rawTarget)) ? Number(rawTarget) : sorted[0] + sorted[sorted.length - 1]

  const steps: VisualStep[] = []
  let l = 0
  let r = sorted.length - 1

  while (l < r) {
    const sum = sorted[l] + sorted[r]
    const found = sum === target
    steps.push({
      step: steps.length + 1,
      title: found ? `Match Found: ${sorted[l]} + ${sorted[r]} = ${target}` : `Compare sum ${sum} vs target ${target}`,
      narration: found
        ? `Indices l=${l} and r=${r} add up to ${target}. Optimal Two Pointers completes in O(N) time and O(1) space!`
        : sum < target
        ? `${sorted[l]} + ${sorted[r]} = ${sum} < ${target}. Because the array is sorted, increment left pointer l → ${l + 1} to increase the sum.`
        : `${sorted[l]} + ${sorted[r]} = ${sum} > ${target}. Because the array is sorted, decrement right pointer r → ${r - 1} to decrease the sum.`,
      pointers: { l, r },
      highlight_indices: found ? [l, r] : sum < target ? [l] : [r],
      window_range: [l, r],
      formula: `${sorted[l]} + ${sorted[r]} = ${sum} ${found ? '==' : sum < target ? '<' : '>'} ${target}`,
      auxiliary_state: {
        left_val: sorted[l],
        right_val: sorted[r],
        current_sum: sum,
        target,
      },
      quiz_question:
        !found && steps.length === 0 && l + 1 < r
          ? `Current sum is ${sum} and target is ${target}. Which pointer moves next?`
          : undefined,
      quiz_options: !found && steps.length === 0 && l + 1 < r ? ['Move left pointer (l++)', 'Move right pointer (r--)'] : [],
      quiz_answer:
        !found && steps.length === 0 && l + 1 < r
          ? sum < target
            ? 'Move left pointer (l++)'
            : 'Move right pointer (r--)'
          : undefined,
    })
    if (found) break
    if (sum < target) l += 1
    else r -= 1
  }

  if (steps.length === 0 || (sorted[l] + sorted[r] !== target && l >= r)) {
    steps.push({
      step: steps.length + 1,
      title: 'Pointers Crossed — No Exact Pair',
      narration: `Left and right pointers met cleanly after scanning O(N) pairs without matching target ${target}.`,
      pointers: { l },
      highlight_indices: [],
      window_range: null,
      formula: 'l >= r → return None',
      auxiliary_state: { target, result: 'No match' },
    })
  }

  return {
    visualizer_type: 'array',
    pattern_name: 'Two Pointers (Sorted Pair Search)',
    input_summary: `nums = [${sorted.join(', ')}], target = ${target}`,
    array_elements: sorted.map(String),
    steps,
  }
}

function buildGraphDijkstraTrace(rawEdges: string): VisualTrace {
  const parsedEdges: Array<{ source: string; target: string; weight: number }> = []
  const nodeSet = new Set<string>()
  for (const token of rawEdges.split(/[,;\n]+/)) {
    const m = token.trim().match(/^([A-Za-z0-9]+)\s*[-–>:]+\s*([A-Za-z0-9]+)(?:\s*[:=]\s*(\d+))?$/)
    if (m && m[1] !== m[2]) {
      const w = m[3] ? Math.max(1, Number(m[3])) : 1
      parsedEdges.push({ source: m[1].toUpperCase(), target: m[2].toUpperCase(), weight: w })
      nodeSet.add(m[1].toUpperCase())
      nodeSet.add(m[2].toUpperCase())
    }
    if (parsedEdges.length >= 12) break
  }

  const edges =
    parsedEdges.length > 0
      ? parsedEdges
      : [
          { source: 'A', target: 'B', weight: 2 },
          { source: 'A', target: 'C', weight: 5 },
          { source: 'B', target: 'C', weight: 1 },
          { source: 'B', target: 'D', weight: 4 },
          { source: 'C', target: 'D', weight: 1 },
        ]
  const nodeIds = Array.from(
    edges.reduce((s, e) => s.add(e.source).add(e.target), new Set<string>())
  ).slice(0, 8)
  const start = nodeIds[0]

  const dist: Record<string, number> = {}
  const settled = new Set<string>()
  nodeIds.forEach((id) => {
    dist[id] = id === start ? 0 : Infinity
  })

  const adj: Record<string, Array<{ to: string; w: number }>> = {}
  nodeIds.forEach((id) => (adj[id] = []))
  edges.forEach((e) => {
    if (adj[e.source]) adj[e.source].push({ to: e.target, w: e.weight })
  })

  const steps: VisualStep[] = []
  while (settled.size < nodeIds.length) {
    let u: string | null = null
    for (const id of nodeIds) {
      if (!settled.has(id) && (u === null || dist[id] < dist[u])) u = id
    }
    if (!u || !Number.isFinite(dist[u])) break
    settled.add(u)

    const relaxedEdges: string[] = []
    for (const { to, w } of adj[u] || []) {
      if (dist[u] + w < dist[to]) {
        dist[to] = dist[u] + w
        relaxedEdges.push(`${u}->${to}`)
      }
    }

    const nodeStates: Record<string, string> = {}
    nodeIds.forEach((id) => {
      if (id === u) nodeStates[id] = 'current'
      else if (settled.has(id)) nodeStates[id] = 'optimal'
      else if (Number.isFinite(dist[id])) nodeStates[id] = 'frontier'
      else nodeStates[id] = 'unvisited'
    })

    const distSnapshot: Record<string, string> = {}
    nodeIds.forEach((id) => {
      distSnapshot[`dist[${id}]`] = Number.isFinite(dist[id]) ? String(dist[id]) : '∞'
    })

    steps.push({
      step: steps.length + 1,
      title: `Pop Min Node "${u}" (dist = ${dist[u]})`,
      narration:
        relaxedEdges.length > 0
          ? `Settled shortest path to ${u} (${dist[u]}) and relaxed outgoing edge(s): ${relaxedEdges.join(', ')}.`
          : `Settled shortest path to ${u} (${dist[u]}). No shorter neighbors found from ${u}.`,
      node_states: nodeStates,
      active_edges: relaxedEdges,
      formula: relaxedEdges.length > 0 ? `relax(${relaxedEdges.join(', ')})` : `settle(${u})`,
      auxiliary_state: distSnapshot,
    })
  }

  return {
    visualizer_type: 'graph',
    pattern_name: 'Dijkstra Shortest Path (Min-Heap Greedy)',
    input_summary: `source = ${start}, edges = ${edges.map((e) => `${e.source}->${e.target}:${e.weight}`).join(', ')}`,
    nodes: nodeIds.map((id) => ({ id, label: id })),
    edges: edges.map((e) => ({ source: e.source, target: e.target, weight: String(e.weight), directed: true })),
    steps,
  }
}

interface BstNode {
  val: number
  id: string
  parentId: string | null
  left: BstNode | null
  right: BstNode | null
}

function buildBstSearchTrace(rawVals: string, rawSearch: string): VisualTrace {
  const nums = Array.from(
    new Set(
      rawVals
        .split(/[\s,]+/)
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n))
    )
  ).slice(0, 11)
  const values = nums.length >= 2 ? nums : [10, 5, 15, 3, 7, 18]
  const target = Number.isFinite(Number(rawSearch)) ? Number(rawSearch) : 7

  let root: BstNode | null = null
  const nodesOut: Array<{ id: string; label: string; parent_id: string | null }> = []
  const edgesOut: Array<{ source: string; target: string; directed: boolean }> = []

  for (const val of values) {
    const id = `n${val}`
    if (!root) {
      root = { val, id, parentId: null, left: null, right: null }
      nodesOut.push({ id, label: String(val), parent_id: null })
      continue
    }
    let cur: BstNode = root
    while (true) {
      if (val < cur.val) {
        if (!cur.left) {
          cur.left = { val, id, parentId: cur.id, left: null, right: null }
          nodesOut.push({ id, label: String(val), parent_id: cur.id })
          edgesOut.push({ source: cur.id, target: id, directed: true })
          break
        }
        cur = cur.left
      } else {
        if (!cur.right) {
          cur.right = { val, id, parentId: cur.id, left: null, right: null }
          nodesOut.push({ id, label: String(val), parent_id: cur.id })
          edgesOut.push({ source: cur.id, target: id, directed: true })
          break
        }
        cur = cur.right
      }
    }
  }

  const steps: VisualStep[] = []
  const visited: string[] = []
  let cur: BstNode | null = root
  while (cur) {
    const found = cur.val === target
    const nodeStates: Record<string, string> = {}
    visited.forEach((vid) => (nodeStates[vid] = 'visited'))
    nodeStates[cur.id] = found ? 'optimal' : 'current'

    const activeEdges: string[] = []
    if (cur.parentId) activeEdges.push(`${cur.parentId}->${cur.id}`)

    steps.push({
      step: steps.length + 1,
      title: found ? `Target ${target} Located!` : `Inspect Node ${cur.val} vs Target ${target}`,
      narration: found
        ? `cur.val == ${target}. BST invariant prunes the opposite subtree at every hop for O(H) lookup.`
        : target < cur.val
        ? `${target} < ${cur.val}, so branch LEFT into smaller values.`
        : `${target} > ${cur.val}, so branch RIGHT into larger values.`,
      node_states: nodeStates,
      active_edges: activeEdges,
      formula: found ? `${cur.val} == ${target} → HIT` : `${target} ${target < cur.val ? '<' : '>'} ${cur.val}`,
      auxiliary_state: { current_node: cur.val, target, path_depth: visited.length + 1 },
    })
    if (found) break
    visited.push(cur.id)
    cur = target < cur.val ? cur.left : cur.right
  }

  if (!cur) {
    const nodeStates: Record<string, string> = {}
    visited.forEach((vid) => (nodeStates[vid] = 'visited'))
    steps.push({
      step: steps.length + 1,
      title: `Reached NULL — ${target} Not In BST`,
      narration: `Descended to an empty child pointer; ${target} does not exist in this BST.`,
      node_states: nodeStates,
      active_edges: [],
      formula: `node == null → False`,
      auxiliary_state: { target, found: false },
    })
  }

  return {
    visualizer_type: 'tree',
    pattern_name: 'Binary Search Tree Search (O(H) Pruning)',
    input_summary: `insert = [${values.join(', ')}], find = ${target}`,
    nodes: nodesOut,
    edges: edgesOut,
    steps,
  }
}

function buildLcsDpTrace(rawA: string, rawB: string): VisualTrace {
  const s1 = (rawA.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'AGGT').slice(0, 6)
  const s2 = (rawB.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'GXTX').slice(0, 6)
  const m = s1.length
  const n = s2.length

  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0))
  const steps: VisualStep[] = []

  const snapshotGrid = (rDone: number, cDone: number) =>
    dp.map((row, r) =>
      row.map((val, c) => (r === 0 || c === 0 || r < rDone || (r === rDone && c <= cDone) ? String(val) : '·'))
    )

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const match = s1[i - 1] === s2[j - 1]
      dp[i][j] = match ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1])
      steps.push({
        step: steps.length + 1,
        title: `Compute dp[${i}][${j}] (${s1[i - 1]} vs ${s2[j - 1]})`,
        narration: match
          ? `'${s1[i - 1]}' matches '${s2[j - 1]}'! Extend diagonal subproblem dp[${i - 1}][${j - 1}] + 1 = ${dp[i][j]}.`
          : `'${s1[i - 1]}' != '${s2[j - 1]}'. Take max of top dp[${i - 1}][${j}]=${dp[i - 1][j]} and left dp[${i}][${j - 1}]=${dp[i][j - 1]} → ${dp[i][j]}.`,
        grid_values: snapshotGrid(i, j),
        active_cell: [i, j],
        source_cells: match ? [[i - 1, j - 1]] : [[i - 1, j], [i, j - 1]],
        formula: match
          ? `dp[${i}][${j}] = dp[${i - 1}][${j - 1}] + 1 = ${dp[i][j]}`
          : `dp[${i}][${j}] = max(${dp[i - 1][j]}, ${dp[i][j - 1]}) = ${dp[i][j]}`,
        auxiliary_state: { s1_char: s1[i - 1], s2_char: s2[j - 1], lcs_so_far: dp[m][n] },
      })
    }
  }

  return {
    visualizer_type: 'dp_grid',
    pattern_name: '2D Dynamic Programming (LCS Table)',
    input_summary: `s1 = "${s1}", s2 = "${s2}" (Final LCS = ${dp[m][n]})`,
    row_labels: ['∅', ...s1.split('')],
    col_labels: ['∅', ...s2.split('')],
    steps,
  }
}

export default function PublicVisualizersPage() {
  const { user, loading: authLoading } = useAuth()
  const isAuthed = Boolean(user)

  const [tab, setTab] = useState<EngineTab>('array')
  const [stepIdx, setStepIdx] = useState(0)

  const [arrInput, setArrInput] = useState('2, 7, 11, 15, 20')
  const [arrTarget, setArrTarget] = useState('22')
  const [graphEdgesInput, setGraphEdgesInput] = useState('A-B:2, A-C:5, B-C:1, B-D:4, C-D:1')
  const [treeValsInput, setTreeValsInput] = useState('10, 5, 15, 3, 7, 18')
  const [treeTargetInput, setTreeTargetInput] = useState('7')
  const [dpStrA, setDpStrA] = useState('AGGT')
  const [dpStrB, setDpStrB] = useState('GXTX')

  const isLockedEngine = !isAuthed && (tab === 'tree' || tab === 'dp_grid')

  const activeTrace = useMemo(() => {
    if (tab === 'array') return buildTwoPointersTrace(arrInput, arrTarget)
    if (tab === 'graph') return buildGraphDijkstraTrace(graphEdgesInput)
    if (tab === 'tree') return buildBstSearchTrace(treeValsInput, treeTargetInput)
    return buildLcsDpTrace(dpStrA, dpStrB)
  }, [tab, arrInput, arrTarget, graphEdgesInput, treeValsInput, treeTargetInput, dpStrA, dpStrB])

  return (
    <div className="min-h-screen">
      <Navbar />

      <main className="w-full max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex flex-col md:flex-row justify-between md:items-end gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase text-[var(--dia-accent)] mb-1">
              <Cpu className="w-3.5 h-3.5" />
              <span>
                {isAuthed
                  ? 'Live Browser State-Machine Lab · Full 4-Engine Access'
                  : 'Free Guest Preview · 2 of 4 Engines (Preset Inputs)'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--dia-fg)]">
              Interactive Algorithm Visualizers
            </h1>
            <p className="text-sm text-[var(--dia-muted)] mt-1 max-w-2xl">
              {isAuthed
                ? 'Edit arrays, weighted graphs, BST nodes, or DP strings right in your browser and step through deterministic state transitions.'
                : 'Preview Array Two Pointers and Graph Dijkstra simulations with preset inputs. Sign in free to edit custom inputs and unlock BST & 2D DP engines.'}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" href="/explore">
              Explore Pattern Library
            </Button>
            {!authLoading &&
              (isAuthed ? (
                <Button variant="primary" size="sm" href="/problems/new">
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Import Problem for AI Trace</span>
                </Button>
              ) : (
                <Button variant="primary" size="sm" href="/register">
                  Sign Up Free
                </Button>
              ))}
          </div>
        </div>

        {/* Engine Selector Tabs */}
        <div data-tour="vis-engines" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { id: 'array' as const, label: 'Array & Two Pointers', icon: Cpu, locked: false },
            { id: 'graph' as const, label: 'Graph Shortest Path', icon: Network, locked: false },
            { id: 'tree' as const, label: 'Binary Search Tree', icon: GitBranch, locked: !isAuthed },
            { id: 'dp_grid' as const, label: '2D DP Grid (LCS)', icon: Grid3X3, locked: !isAuthed },
          ].map((item) => {
            const Icon = item.icon
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id)
                  setStepIdx(0)
                }}
                className={`p-3.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                  active
                    ? 'bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)] border-[var(--dia-accent)] shadow-sm'
                    : 'bg-[var(--dia-surface-solid)] text-[var(--dia-fg)] border-[var(--dia-border-subtle)] hover:border-[var(--dia-accent)]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="text-xs sm:text-sm font-mono font-bold">{item.label}</span>
                </span>
                {item.locked && <Lock className="w-3.5 h-3.5 opacity-80 shrink-0" />}
              </button>
            )
          })}
        </div>

        {isLockedEngine ? (
          <MotionCard className="p-8 rounded-2xl text-center space-y-3">
            <div className="w-11 h-11 rounded-xl bg-[var(--dia-sub)] border border-[var(--dia-border)] mx-auto flex items-center justify-center text-[var(--dia-accent)]">
              <Lock className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-bold text-[var(--dia-fg)]">
              {tab === 'tree' ? 'Binary Search Tree Engine' : '2D Dynamic Programming Grid Engine'} Requires a Free Account
            </h2>
            <p className="text-xs text-[var(--dia-muted)] max-w-lg mx-auto leading-relaxed">
              Guests can explore the Array Two Pointers and Graph Dijkstra engines with preset examples. Create a free account or sign in to edit custom inputs and unlock all 4 state-machine engines.
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <Button variant="primary" size="sm" href="/register">
                Create Free Account
              </Button>
              <Button variant="outline" size="sm" href="/login">
                Sign In
              </Button>
            </div>
          </MotionCard>
        ) : (
          <>
            {/* Live Editable Input Bar */}
            <div data-tour="vis-inputs">
            <MotionCard className="p-4 rounded-2xl space-y-2">
              {tab === 'array' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="md:col-span-2">
                    <label className="block font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1">
                      Array Integers (comma-separated, auto-sorted for Two Pointers)
                    </label>
                    <input
                      type="text"
                      value={arrInput}
                      readOnly={!isAuthed}
                      onChange={(e) => {
                        if (!isAuthed) return
                        setArrInput(e.target.value)
                        setStepIdx(0)
                      }}
                      className={`w-full px-3 py-2 rounded-lg border border-[var(--dia-border)] font-mono outline-none focus:border-[var(--dia-accent)] ${
                        !isAuthed ? 'opacity-75 cursor-not-allowed' : ''
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1">
                      Target Pair Sum
                    </label>
                    <input
                      type="text"
                      value={arrTarget}
                      readOnly={!isAuthed}
                      onChange={(e) => {
                        if (!isAuthed) return
                        setArrTarget(e.target.value)
                        setStepIdx(0)
                      }}
                      className={`w-full px-3 py-2 rounded-lg border border-[var(--dia-border)] font-mono outline-none focus:border-[var(--dia-accent)] ${
                        !isAuthed ? 'opacity-75 cursor-not-allowed' : ''
                      }`}
                    />
                  </div>
                </div>
              )}

              {tab === 'graph' && (
                <div className="text-xs">
                  <label className="block font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1">
                    Directed Weighted Edges (format: U-V:W, comma-separated, max 8 nodes)
                  </label>
                  <input
                    type="text"
                    value={graphEdgesInput}
                    readOnly={!isAuthed}
                    onChange={(e) => {
                      if (!isAuthed) return
                      setGraphEdgesInput(e.target.value)
                      setStepIdx(0)
                    }}
                    className={`w-full px-3 py-2 rounded-lg border border-[var(--dia-border)] font-mono outline-none focus:border-[var(--dia-accent)] ${
                      !isAuthed ? 'opacity-75 cursor-not-allowed' : ''
                    }`}
                  />
                </div>
              )}

              {tab === 'tree' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="md:col-span-2">
                    <label className="block font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1">
                      BST Insertion Order (comma-separated integers)
                    </label>
                    <input
                      type="text"
                      value={treeValsInput}
                      onChange={(e) => {
                        setTreeValsInput(e.target.value)
                        setStepIdx(0)
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--dia-border)] font-mono outline-none focus:border-[var(--dia-accent)]"
                    />
                  </div>
                  <div>
                    <label className="block font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1">
                      Search Value
                    </label>
                    <input
                      type="text"
                      value={treeTargetInput}
                      onChange={(e) => {
                        setTreeTargetInput(e.target.value)
                        setStepIdx(0)
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--dia-border)] font-mono outline-none focus:border-[var(--dia-accent)]"
                    />
                  </div>
                </div>
              )}

              {tab === 'dp_grid' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1">
                      String 1 (up to 6 chars)
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      value={dpStrA}
                      onChange={(e) => {
                        setDpStrA(e.target.value)
                        setStepIdx(0)
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--dia-border)] font-mono outline-none focus:border-[var(--dia-accent)] uppercase"
                    />
                  </div>
                  <div>
                    <label className="block font-mono font-semibold uppercase text-[var(--dia-muted)] mb-1">
                      String 2 (up to 6 chars)
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      value={dpStrB}
                      onChange={(e) => {
                        setDpStrB(e.target.value)
                        setStepIdx(0)
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--dia-border)] font-mono outline-none focus:border-[var(--dia-accent)] uppercase"
                    />
                  </div>
                </div>
              )}

              {!isAuthed && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] font-mono text-[var(--dia-muted)]">
                  <span>Preset preview mode — sign in free to edit custom inputs &amp; unlock Tree + 2D DP engines.</span>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" href="/login">
                      Sign In
                    </Button>
                  </div>
                </div>
              )}
            </MotionCard>
            </div>

            {/* Interactive Visualizer Stage */}
            <AlgorithmVisualizer
              problemId={`public-${tab}`}
              trace={activeTrace}
              stepIdx={stepIdx}
              onStepIdxChange={setStepIdx}
              readOnlyLocal
            />
          </>
        )}

        {/* Role-Aware Studio CTA (no login buttons when already signed in) */}
        <MotionCard className="p-6 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[var(--dia-accent)]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isAuthed ? 'AI TRACE GENERATOR READY' : 'NEXT STEP IN DIA STUDIO'}</span>
            </div>
            <h2 className="text-lg font-bold text-[var(--dia-fg)]">
              {isAuthed
                ? 'Generate custom AI state-machine traces for any LeetCode or Codeforces problem'
                : 'Want AI to turn ANY LeetCode or Codeforces problem into a live state machine?'}
            </h2>
            <p className="text-xs text-[var(--dia-muted)]">
              {isAuthed
                ? 'Import any problem URL or jump back to your Command Center to review spaced-repetition targets.'
                : 'Sign in free to generate 3-stage solutions, AI visual traces, 2-speaker DIA Pulse voice explainers, and SM-2 spaced revisions.'}
            </p>
          </div>
          {!authLoading &&
            (isAuthed ? (
              <div className="flex gap-2 shrink-0">
                <Button variant="primary" href="/problems/new">
                  <PlusCircle className="w-4 h-4" />
                  <span>Import Problem</span>
                </Button>
                <Button variant="outline" href="/dashboard">
                  <LayoutDashboard className="w-4 h-4" />
                  <span>Open Dashboard</span>
                </Button>
              </div>
            ) : (
              <div className="flex gap-2 shrink-0">
                <Button variant="primary" href="/register">
                  Create Free Account
                </Button>
                <Button variant="outline" href="/login">
                  Sign In
                </Button>
              </div>
            ))}
        </MotionCard>
      </main>
    </div>
  )
}
