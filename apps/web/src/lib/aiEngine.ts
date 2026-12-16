import { get, post } from './api'
import { KERNEL_TOKEN_STORAGE_KEY } from './codeRunner'

const LOOPBACK_URL = 'http://127.0.0.1:47821'
export const AI_ENGINE_STORAGE_KEY = 'dia_ai_engine_v1'

export type AiEngineMode = 'cloud' | 'local_ollama' | 'byok'
export type ByokProvider = 'groq' | 'gemini' | 'openrouter' | 'cerebras' | 'mistral'
export type LocalLlmBackend = 'ollama' | 'lmstudio'

export interface AiEngineConfig {
  mode: AiEngineMode
  localBackend: LocalLlmBackend
  localModel: string
  byokProvider: ByokProvider
  byokModel: string
  byokKey: string
}

export const DEFAULT_AI_ENGINE_CONFIG: AiEngineConfig = {
  mode: 'cloud',
  localBackend: 'ollama',
  localModel: '',
  byokProvider: 'groq',
  byokModel: '',
  byokKey: '',
}

export const BYOK_PROVIDER_DEFAULTS: Record<
  ByokProvider,
  { label: string; placeholderModel: string; hint: string }
> = {
  groq: {
    label: 'Groq (Ultra-Fast Llama / Qwen)',
    placeholderModel: 'llama-3.3-70b-versatile',
    hint: 'Starts with gsk_... (free tier at console.groq.com)',
  },
  gemini: {
    label: 'Google Gemini',
    placeholderModel: 'gemini-2.5-flash',
    hint: 'AI Studio key AIza... (aistudio.google.com)',
  },
  openrouter: {
    label: 'OpenRouter',
    placeholderModel: 'deepseek/deepseek-r1:free',
    hint: 'Starts with sk-or-... (supports :free models)',
  },
  cerebras: {
    label: 'Cerebras Cloud',
    placeholderModel: 'llama-3.3-70b',
    hint: 'Free high-speed Llama inference (cloud.cerebras.ai)',
  },
  mistral: {
    label: 'Mistral AI',
    placeholderModel: 'codestral-latest',
    hint: 'Mistral La Plateforme key (console.mistral.ai)',
  },
}

const AI_HEADER_PATHS = ['/analyze-full', '/visualize', '/audio-explainer', '/review-code']

export function getAiEngineConfig(): AiEngineConfig {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return DEFAULT_AI_ENGINE_CONFIG
  }
  try {
    const raw = localStorage.getItem(AI_ENGINE_STORAGE_KEY)
    if (!raw) return DEFAULT_AI_ENGINE_CONFIG
    const parsed = JSON.parse(raw)
    return {
      ...DEFAULT_AI_ENGINE_CONFIG,
      ...(typeof parsed === 'object' && parsed ? parsed : {}),
    }
  } catch {
    return DEFAULT_AI_ENGINE_CONFIG
  }
}

export function saveAiEngineConfig(config: AiEngineConfig): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return
  localStorage.setItem(AI_ENGINE_STORAGE_KEY, JSON.stringify(config))
  window.dispatchEvent(new CustomEvent('dia:ai-engine-changed', { detail: config }))
}

export function getByokHeadersForPath(path: string): Record<string, string> {
  if (!AI_HEADER_PATHS.some((suffix) => path.includes(suffix))) {
    return {}
  }
  const cfg = getAiEngineConfig()
  const key = cfg.byokKey.trim()
  if (cfg.mode !== 'byok' || key.length < 10) {
    return {}
  }
  const headers: Record<string, string> = {
    'X-User-LLM-Provider': cfg.byokProvider,
    'X-User-LLM-Key': key,
  }
  if (cfg.byokModel.trim()) {
    headers['X-User-LLM-Model'] = cfg.byokModel.trim()
  }
  return headers
}

export interface LocalLlmDiscovery {
  ok: boolean
  runnerOnline: boolean
  runnerPaired: boolean
  backends: {
    ollama: { available: boolean; models: string[] }
    lmstudio: { available: boolean; models: string[] }
  }
  error?: string
}

export async function fetchLocalLlmModels(): Promise<LocalLlmDiscovery> {
  const emptyBackends = {
    ollama: { available: false, models: [] },
    lmstudio: { available: false, models: [] },
  }
  if (typeof window === 'undefined') {
    return { ok: false, runnerOnline: false, runnerPaired: false, backends: emptyBackends }
  }
  const token = localStorage.getItem(KERNEL_TOKEN_STORAGE_KEY) || ''
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 3000)
    const healthRes = await fetch(`${LOOPBACK_URL}/health`, {
      headers: token ? { 'X-DIA-Runner-Token': token } : {},
      signal: controller.signal,
    })
    clearTimeout(timer)
    if (!healthRes.ok) {
      return {
        ok: false,
        runnerOnline: false,
        runnerPaired: false,
        backends: emptyBackends,
        error: `Local runner responded HTTP ${healthRes.status}`,
      }
    }
    const health = await healthRes.json()
    const backends = health.local_llms || emptyBackends
    return {
      ok: true,
      runnerOnline: true,
      runnerPaired: Boolean(health.paired),
      backends: {
        ollama: {
          available: Boolean(backends?.ollama?.available),
          models: Array.isArray(backends?.ollama?.models) ? backends.ollama.models : [],
        },
        lmstudio: {
          available: Boolean(backends?.lmstudio?.available),
          models: Array.isArray(backends?.lmstudio?.models) ? backends.lmstudio.models : [],
        },
      },
    }
  } catch {
    return {
      ok: false,
      runnerOnline: false,
      runnerPaired: false,
      backends: emptyBackends,
      error: 'Local OS Kernel (127.0.0.1:47821) is not running. Start or connect the kernel first.',
    }
  }
}

export async function fetchCloudProvidersStatus(): Promise<{
  slots: Array<{
    provider: string
    model: string
    tier: string
    available: boolean
    cooldown_remaining_sec: number
  }>
  available_count: number
  total_count: number
} | null> {
  try {
    return await get('/api/v1/ai/providers/status')
  } catch {
    return null
  }
}

function stripJsonFences(raw: string): string {
  let text = (raw || '').trim()
  if (text.startsWith('```')) {
    text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
  }
  const firstBrace = text.indexOf('{')
  const lastBrace = text.lastIndexOf('}')
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return text.slice(firstBrace, lastBrace + 1)
  }
  return text
}

async function generateViaLocalRunner(params: {
  backend: LocalLlmBackend
  model: string
  prompt: string
  system?: string
  temperature?: number
  jsonMode?: boolean
}): Promise<{ content: string; model: string; backend: LocalLlmBackend }> {
  const token =
    typeof window !== 'undefined' ? localStorage.getItem(KERNEL_TOKEN_STORAGE_KEY) || '' : ''
  if (!token) {
    throw new Error(
      'Local OS Kernel is not paired. Open Code Editor and click "Connect Kernel" first.'
    )
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 125000)
  try {
    const res = await fetch(`${LOOPBACK_URL}/llm/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-DIA-Runner-Token': token,
      },
      body: JSON.stringify({
        backend: params.backend,
        model: params.model,
        prompt: params.prompt,
        system: params.system || '',
        temperature: params.temperature ?? 0.2,
        json_mode: params.jsonMode ?? true,
      }),
      signal: controller.signal,
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok || !body?.ok) {
      throw new Error(body?.error || `Local AI runner error (${res.status})`)
    }
    return {
      content: String(body.content || ''),
      model: String(body.model || params.model),
      backend: params.backend,
    }
  } finally {
    clearTimeout(timer)
  }
}

function asStringArray(val: unknown): string[] {
  if (Array.isArray(val)) return val.map((x) => String(x)).filter(Boolean)
  if (typeof val === 'string' && val.trim()) return [val.trim()]
  return []
}

function normalizeStage1(raw: any, title: string): Record<string, any> {
  const pa = raw?.problem_analysis || {}
  const pd = raw?.pattern_detection || {}
  const rec = raw?.recommendations || {}
  return {
    problem_analysis: {
      objective: String(pa.objective || `Solve ${title} optimally within time/space bounds.`),
      inputs: String(pa.inputs || pa.input_spec || 'Standard problem inputs as specified.'),
      outputs: String(pa.outputs || pa.output_spec || 'Expected return value / stdout output.'),
      constraints: asStringArray(pa.constraints),
      edge_cases: asStringArray(pa.edge_cases),
      observations: asStringArray(pa.observations),
      difficulty_assessment: String(pa.difficulty_assessment || 'medium'),
    },
    pattern_detection: {
      primary_pattern: String(pd.primary_pattern || 'Algorithmic Problem Solving'),
      secondary_patterns: asStringArray(pd.secondary_patterns),
      candidate_algorithms: asStringArray(pd.candidate_algorithms),
      data_structures: asStringArray(pd.data_structures),
      confidence_score:
        typeof pd.confidence_score === 'number'
          ? Math.max(0, Math.min(1, pd.confidence_score))
          : 0.85,
      reasoning: String(pd.reasoning || 'Selected based on input constraints and state transitions.'),
    },
    recommendations: {
      related_problems: asStringArray(rec.related_problems),
      weak_patterns: asStringArray(rec.weak_patterns),
      revision_tasks: asStringArray(rec.revision_tasks),
      next_objectives: asStringArray(rec.next_objectives),
    },
  }
}

function normalizeStage2(raw: any): Record<string, any> {
  const allowedTypes = ['brute_force', 'optimized', 'optimal']
  const rawApproaches = Array.isArray(raw?.approaches) ? raw.approaches : []
  const approaches = (rawApproaches.length > 0 ? rawApproaches : [{}]).slice(0, 3).map((a: any, idx: number) => {
    const rawType = String(a?.approach_type || '').toLowerCase()
    const approachType = allowedTypes.includes(rawType)
      ? rawType
      : allowedTypes[Math.min(idx, 2)]
    return {
      approach_type: approachType,
      description: String(a?.description || `${approachType.replace('_', ' ')} approach`),
      bottleneck: String(a?.bottleneck || (approachType === 'optimal' ? 'Optimal bound reached' : 'Suboptimal scaling')),
      mental_leap: String(a?.mental_leap || 'Eliminate redundant work with structured state tracking.'),
      algorithm_steps: asStringArray(a?.algorithm_steps),
      python_code: String(a?.python_code || '# Local model omitted Python code'),
      cpp_code: String(a?.cpp_code || '// Local model omitted C++ code'),
      rust_code: String(a?.rust_code || '// Local model omitted Rust code'),
      time_complexity: String(a?.time_complexity || 'O(N)'),
      space_complexity: String(a?.space_complexity || 'O(N)'),
      correctness_notes: String(a?.correctness_notes || 'Maintains invariant across all valid inputs.'),
      trade_offs: String(a?.trade_offs || 'Time vs auxiliary memory trade-off.'),
    }
  })

  const comp = raw?.complexity || {}
  const exp = raw?.explanation || {}
  return {
    approaches,
    complexity: {
      time_complexity: String(comp.time_complexity || approaches[approaches.length - 1].time_complexity),
      space_complexity: String(comp.space_complexity || approaches[approaches.length - 1].space_complexity),
      bottlenecks: asStringArray(comp.bottlenecks),
      constraint_compatibility: String(comp.constraint_compatibility || 'Fits within typical judge limits.'),
      trade_offs: String(comp.trade_offs || 'Balanced time and space usage.'),
      optimization_opportunities: asStringArray(comp.optimization_opportunities),
    },
    explanation: {
      algorithm_explanation: String(exp.algorithm_explanation || 'Step-by-step trace of the optimal solution.'),
      step_by_step: asStringArray(exp.step_by_step),
      dry_run: String(exp.dry_run || 'Trace state variables from initial input through termination.'),
      correctness_reasoning: String(exp.correctness_reasoning || 'Loop invariant guarantees correctness.'),
      optimization_reasoning: String(exp.optimization_reasoning || 'Avoids recomputing overlapping states.'),
      real_world_applications: asStringArray(exp.real_world_applications),
    },
  }
}

export async function runLocalProblemAnalysis(
  problemId: string,
  problem: {
    title: string
    description?: string
    constraints?: unknown[]
    examples?: unknown[]
    platform?: string
  },
  overrideConfig?: AiEngineConfig
): Promise<any> {
  const cfg = overrideConfig || getAiEngineConfig()
  const backend = cfg.localBackend || 'ollama'
  let model = cfg.localModel.trim()

  if (!model) {
    const discovery = await fetchLocalLlmModels()
    if (!discovery.runnerOnline || !discovery.runnerPaired) {
      throw new Error(
        discovery.error || 'Local OS Kernel is not connected. Pair it first to run local models.'
      )
    }
    const candidates = discovery.backends[backend]?.models || []
    if (candidates.length === 0) {
      throw new Error(
        `No models detected in local ${backend}. Pull/load a model (e.g., qwen2.5-coder:7b) first.`
      )
    }
    model = candidates[0]
  }

  const stage1Prompt = `Analyze this DSA problem and return ONE strict JSON object with keys "problem_analysis", "pattern_detection", "recommendations".
Problem: ${problem.title} (${problem.platform || 'general'})
Statement: ${(problem.description || '').slice(0, 3500)}
Constraints: ${JSON.stringify((problem.constraints || []).slice(0, 10))}
Examples: ${JSON.stringify((problem.examples || []).slice(0, 2))}

JSON shape:
{
  "problem_analysis": {"objective": str, "inputs": str, "outputs": str, "constraints": [str], "edge_cases": [str], "observations": [str], "difficulty_assessment": "easy|medium|hard"},
  "pattern_detection": {"primary_pattern": str, "secondary_patterns": [str], "candidate_algorithms": [str], "data_structures": [str], "confidence_score": 0.9, "reasoning": str},
  "recommendations": {"related_problems": [str], "weak_patterns": [str], "revision_tasks": [str], "next_objectives": [str]}
}`

  const res1 = await generateViaLocalRunner({
    backend,
    model,
    prompt: stage1Prompt,
    system: 'Return strictly valid JSON matching the requested schema. No markdown fences.',
    temperature: 0.2,
    jsonMode: true,
  })
  const stage1 = normalizeStage1(JSON.parse(stripJsonFences(res1.content)), problem.title)

  const stage2Prompt = `Synthesize Brute Force -> Optimized -> Optimal solutions for "${problem.title}" (${stage1.pattern_detection.primary_pattern}).
Return ONE strict JSON object with keys "approaches" (array of 3 objects with approach_type strictly brute_force, optimized, optimal), "complexity", "explanation".
Each approach needs: approach_type, description, bottleneck, mental_leap, algorithm_steps ([str]), python_code, cpp_code, rust_code, time_complexity, space_complexity, correctness_notes, trade_offs.
"complexity" needs: time_complexity, space_complexity, bottlenecks ([str]), constraint_compatibility, trade_offs, optimization_opportunities ([str]).
"explanation" needs: algorithm_explanation, step_by_step ([str]), dry_run (str), correctness_reasoning, optimization_reasoning, real_world_applications ([str]).`

  const res2 = await generateViaLocalRunner({
    backend,
    model,
    prompt: stage2Prompt,
    system: 'Return strictly valid JSON matching the requested schema. No markdown fences.',
    temperature: 0.2,
    jsonMode: true,
  })
  const stage2 = normalizeStage2(JSON.parse(stripJsonFences(res2.content)))

  return post(`/api/v1/problems/${problemId}/analyses/import-local`, {
    stage1,
    stage2,
    provider_name: `local-${backend}`,
    model_name: model,
  })
}

export async function runLocalCodeReview(
  language: string,
  sourceCode: string,
  problemTitle: string,
  overrideConfig?: AiEngineConfig
): Promise<{
  estimated_complexity: string
  tle_risk: string
  warnings: string[]
  optimization_tips: string[]
  review_mode: string
}> {
  const cfg = overrideConfig || getAiEngineConfig()
  const backend = cfg.localBackend || 'ollama'
  let model = cfg.localModel.trim()
  if (!model) {
    const discovery = await fetchLocalLlmModels()
    model = discovery.backends[backend]?.models?.[0] || ''
  }
  if (!model) {
    throw new Error(`No local ${backend} model available for code review.`)
  }

  const prompt = `Review this ${language} solution for "${problemTitle}".
Return strict JSON with keys: estimated_complexity (string), tle_risk (string), warnings (array of <=3 strings), optimization_tips (array of <=3 strings).
Code:
${sourceCode.slice(0, 4000)}`

  const res = await generateViaLocalRunner({
    backend,
    model,
    prompt,
    system: 'Return strictly valid JSON only.',
    temperature: 0.2,
    jsonMode: true,
  })
  const parsed = JSON.parse(stripJsonFences(res.content))
  return {
    estimated_complexity: String(parsed?.estimated_complexity || 'Analyze locally'),
    tle_risk: String(parsed?.tle_risk || 'Unknown'),
    warnings: asStringArray(parsed?.warnings).slice(0, 4),
    optimization_tips: asStringArray(parsed?.optimization_tips).slice(0, 4),
    review_mode: `local-${backend} (${model})`,
  }
}
