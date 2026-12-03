export type EditorLanguage =
  | 'cpp'
  | 'python'
  | 'c'
  | 'java'
  | 'javascript'
  | 'typescript'
  | 'rust'
  | 'gdscript'
  | 'go'

export interface LanguageSpec {
  id: EditorLanguage
  label: string
  monacoId: string
  ext: string
  runtimeKind: 'browser-worker' | 'browser-wasm' | 'hybrid-compiled'
  runtimeBadge: string
  starter: string
}

export const SUPPORTED_LANGUAGES: LanguageSpec[] = [
  {
    id: 'cpp',
    label: 'C++ 20',
    monacoId: 'cpp',
    ext: 'cpp',
    runtimeKind: 'hybrid-compiled',
    runtimeBadge: 'Local OS Kernel (g++) / Compiler',
    starter: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    vector<int> nums = {2, 7, 11, 15};
    int target = 9;
    cout << "Optimal ready! Array size = " << nums.size() << ", target = " << target << "\\n";
    return 0;
}
`,
  },
  {
    id: 'python',
    label: 'Python 3',
    monacoId: 'python',
    ext: 'py',
    runtimeKind: 'browser-wasm',
    runtimeBadge: 'Browser WASM (Pyodide) / Local OS',
    starter: `import sys

def solve():
    data = sys.stdin.read().strip()
    nums = [2, 7, 11, 15]
    target = 9
    seen = {}
    for i, x in enumerate(nums):
        if target - x in seen:
            print(f"Answer indices: {[seen[target - x], i]}")
            return
        seen[x] = i

if __name__ == "__main__":
    solve()
`,
  },
  {
    id: 'c',
    label: 'C (C17)',
    monacoId: 'c',
    ext: 'c',
    runtimeKind: 'hybrid-compiled',
    runtimeBadge: 'Local OS Kernel (gcc) / Compiler',
    starter: `#include <stdio.h>

int main(void) {
    int arr[] = {3, 1, 5, 2, 4};
    int n = sizeof(arr) / sizeof(arr[0]);
    printf("C kernel ready, n = %d\\n", n);
    return 0;
}
`,
  },
  {
    id: 'java',
    label: 'Java 17',
    monacoId: 'java',
    ext: 'java',
    runtimeKind: 'hybrid-compiled',
    runtimeBadge: 'Local OS Kernel (javac) / Compiler',
    starter: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        int[] nums = {2, 7, 11, 15};
        System.out.println("Java Main ready, nums.length = " + nums.length);
    }
}
`,
  },
  {
    id: 'javascript',
    label: 'JavaScript',
    monacoId: 'javascript',
    ext: 'js',
    runtimeKind: 'browser-worker',
    runtimeBadge: 'Browser CPU Web Worker',
    starter: `function twoSum(nums, target) {
  const seen = new Map();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (seen.has(need)) return [seen.get(need), i];
    seen.set(nums[i], i);
  }
  return [];
}

console.log("Indices:", JSON.stringify(twoSum([2, 7, 11, 15], 9)));
`,
  },
  {
    id: 'typescript',
    label: 'TypeScript',
    monacoId: 'typescript',
    ext: 'ts',
    runtimeKind: 'browser-worker',
    runtimeBadge: 'Browser CPU Web Worker',
    starter: `function maxSubArray(nums: number[]): number {
  let best: number = nums[0];
  let cur: number = 0;
  for (const x of nums) {
    cur = Math.max(x, cur + x);
    best = Math.max(best, cur);
  }
  return best;
}

console.log("Kadane max:", maxSubArray([-2, 1, -3, 4, -1, 2, 1, -5, 4]));
`,
  },
  {
    id: 'rust',
    label: 'Rust',
    monacoId: 'rust',
    ext: 'rs',
    runtimeKind: 'hybrid-compiled',
    runtimeBadge: 'Local OS Kernel (rustc) / Compiler',
    starter: `fn main() {
    let nums = vec![2, 7, 11, 15];
    let sum: i32 = nums.iter().sum();
    println!("Rust vector sum = {}", sum);
}
`,
  },
  {
    id: 'gdscript',
    label: 'GDScript',
    monacoId: 'gdscript',
    ext: 'gd',
    runtimeKind: 'browser-worker',
    runtimeBadge: 'Browser CPU GDScript Worker / Godot',
    starter: `func solve(nums):
\tvar best = nums[0]
\tvar cur = 0
\tfor x in nums:
\t\tcur = max(x, cur + x)
\t\tbest = max(best, cur)
\treturn best

func _ready():
\tvar arr = [-2, 1, -3, 4, -1, 2, 1, -5, 4]
\tprint("GDScript Kadane best: ", solve(arr))
`,
  },
  {
    id: 'go',
    label: 'Go',
    monacoId: 'go',
    ext: 'go',
    runtimeKind: 'hybrid-compiled',
    runtimeBadge: 'Local OS Kernel (go) / Compiler',
    starter: `package main

import "fmt"

func main() {
    nums := []int{2, 7, 11, 15}
    fmt.Println("Go ready, len =", len(nums))
}
`,
  },
]

export interface CodeRunResult {
  status: 'success' | 'runtime_error' | 'compilation_error' | 'timeout' | 'unavailable'
  stdout: string
  stderr: string
  runtimeMs: number
  engine: string
}

export type KernelConnectionMode = 'none' | 'native-pipe' | 'loopback'

export interface KernelStatus {
  connected: boolean
  mode: KernelConnectionMode
  toolchains: string[]
  extensionInstalled: boolean
  extensionId?: string
}

export type OneClickConnectResult =
  | {
      status: 'connected'
      mode: 'native-pipe' | 'loopback'
      toolchains: string[]
      token?: string
      extensionInstalled: boolean
      extensionId?: string
    }
  | {
      status: 'not_installed'
      token: string
      extensionInstalled: boolean
      extensionId?: string
    }

const LOOPBACK_URL = 'http://127.0.0.1:47821'
export const KERNEL_TOKEN_STORAGE_KEY = 'dia_local_runner_token'
export const KERNEL_DISCONNECTED_STORAGE_KEY = 'dia_kernel_disconnected'

export function generatePairingToken(): string {
  const bytes = new Uint8Array(24)
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256)
    }
  }
  let bin = ''
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i])
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function getExtensionInfo(): { installed: boolean; extensionId?: string } {
  if (typeof document === 'undefined') return { installed: false }
  const installed = document.documentElement.dataset.diaCompanion === 'installed'
  const extensionId = document.documentElement.dataset.diaExtensionId || undefined
  return { installed, extensionId }
}

function extractToolchains(raw: Record<string, unknown> | undefined): string[] {
  if (!raw) return []
  return Object.entries(raw)
    .filter(([, ok]) => Boolean(ok))
    .map(([k]) => k)
}

export async function probeNativeExtensionKernel(
  timeoutMs = 1200
): Promise<{ ok: boolean; toolchains: string[]; extensionId?: string }> {
  if (typeof window === 'undefined') return { ok: false, toolchains: [] }
  const { installed, extensionId } = getExtensionInfo()
  if (!installed) return { ok: false, toolchains: [] }

  const requestId = `kh_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      window.removeEventListener('message', onMsg)
      resolve({ ok: false, toolchains: [], extensionId })
    }, timeoutMs)

    function onMsg(ev: MessageEvent) {
      if (ev.source !== window || ev.origin !== window.location.origin) return
      if (ev.data?.type !== 'DIA_NATIVE_KERNEL_HEALTH_RESULT') return
      if (ev.data?.requestId !== requestId) return
      window.clearTimeout(timer)
      window.removeEventListener('message', onMsg)
      if (ev.data?.ok) {
        resolve({
          ok: true,
          toolchains: extractToolchains(ev.data.toolchains),
          extensionId: ev.data.extensionId || extensionId,
        })
      } else {
        resolve({
          ok: false,
          toolchains: [],
          extensionId: ev.data?.extensionId || extensionId,
        })
      }
    }

    window.addEventListener('message', onMsg)
    window.postMessage({ type: 'DIA_NATIVE_KERNEL_HEALTH', requestId }, window.location.origin)
  })
}

export async function runViaNativeExtensionKernel(
  language: EditorLanguage,
  sourceCode: string,
  stdin: string,
  timeoutMs = 15000
): Promise<CodeRunResult | null> {
  if (typeof window === 'undefined') return null
  const { installed } = getExtensionInfo()
  if (!installed) return null

  const requestId = `kr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  const start = performance.now()
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      window.removeEventListener('message', onMsg)
      resolve(null)
    }, timeoutMs)

    function onMsg(ev: MessageEvent) {
      if (ev.source !== window || ev.origin !== window.location.origin) return
      if (ev.data?.type !== 'DIA_NATIVE_KERNEL_RUN_RESULT') return
      if (ev.data?.requestId !== requestId) return
      window.clearTimeout(timer)
      window.removeEventListener('message', onMsg)
      if (!ev.data?.ok || ev.data?.status === 'unavailable') {
        resolve(null)
        return
      }
      resolve({
        status: ev.data.status || 'success',
        stdout: ev.data.stdout || '',
        stderr: ev.data.stderr || '',
        runtimeMs: Number(ev.data.runtime_ms ?? Math.round(performance.now() - start)),
        engine: 'Native OS Kernel (Extension Pipe)',
      })
    }

    window.addEventListener('message', onMsg)
    window.postMessage(
      {
        type: 'DIA_NATIVE_KERNEL_RUN',
        requestId,
        payload: { language, source_code: sourceCode, stdin },
      },
      window.location.origin
    )
  })
}

export async function probeLoopbackKernel(
  token?: string,
  timeoutMs = 1200
): Promise<{ reachable: boolean; paired: boolean; toolchains: string[] }> {
  if (typeof window === 'undefined') {
    return { reachable: false, paired: false, toolchains: [] }
  }
  const ctrl = new AbortController()
  const timer = window.setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const headers: Record<string, string> = {}
    if (token && token.trim()) {
      headers['X-DIA-Runner-Token'] = token.trim()
    }
    const res = await fetch(`${LOOPBACK_URL}/health`, {
      method: 'GET',
      headers,
      signal: ctrl.signal,
    })
    if (!res.ok) {
      return { reachable: false, paired: false, toolchains: [] }
    }
    const data = await res.json()
    return {
      reachable: Boolean(data?.ok),
      paired: Boolean(data?.paired),
      toolchains: extractToolchains(data?.toolchains),
    }
  } catch {
    return { reachable: false, paired: false, toolchains: [] }
  } finally {
    window.clearTimeout(timer)
  }
}

export async function probeAnyLocalKernel(savedToken?: string): Promise<KernelStatus> {
  const ext = getExtensionInfo()
  const native = await probeNativeExtensionKernel(900)
  if (native.ok) {
    return {
      connected: true,
      mode: 'native-pipe',
      toolchains: native.toolchains,
      extensionInstalled: true,
      extensionId: native.extensionId || ext.extensionId,
    }
  }

  // Only probe loopback automatically when user previously paired a token (avoids noisy Chrome PNA console errors)
  if (savedToken && savedToken.trim()) {
    const loopback = await probeLoopbackKernel(savedToken, 900)
    if (loopback.reachable && loopback.paired) {
      return {
        connected: true,
        mode: 'loopback',
        toolchains: loopback.toolchains,
        extensionInstalled: ext.installed,
        extensionId: ext.extensionId,
      }
    }
  }

  return {
    connected: false,
    mode: 'none',
    toolchains: [],
    extensionInstalled: ext.installed,
    extensionId: ext.extensionId,
  }
}

function triggerKernelUri(uri: string): void {
  if (typeof document === 'undefined') return
  const link = document.createElement('a')
  link.href = uri
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

export async function connectLocalKernelOneClick(
  savedToken?: string
): Promise<OneClickConnectResult> {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(KERNEL_DISCONNECTED_STORAGE_KEY)
  }
  const ext = getExtensionInfo()

  // 1. Silent Extension Native Pipe first (zero ports, zero OS popups)
  const native = await probeNativeExtensionKernel(900)
  if (native.ok) {
    return {
      status: 'connected',
      mode: 'native-pipe',
      toolchains: native.toolchains,
      extensionInstalled: true,
      extensionId: native.extensionId || ext.extensionId,
    }
  }

  // 2. Existing paired Loopback runner
  if (savedToken && savedToken.trim()) {
    const existing = await probeLoopbackKernel(savedToken, 900)
    if (existing.reachable && existing.paired) {
      return {
        status: 'connected',
        mode: 'loopback',
        token: savedToken.trim(),
        toolchains: existing.toolchains,
        extensionInstalled: ext.installed,
        extensionId: ext.extensionId,
      }
    }
  }

  // 3. Mint fresh cryptographic pairing token & trigger dia-kernel:// OS wake
  const freshToken = generatePairingToken()
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(KERNEL_TOKEN_STORAGE_KEY, freshToken)
    const uri = `dia-kernel://pair?token=${encodeURIComponent(freshToken)}&origin=${encodeURIComponent(window.location.origin)}`
    triggerKernelUri(uri)
  }

  // 4. Poll localhost for up to ~3.5s waiting for OS protocol handler to wake / rotate
  const deadline = Date.now() + 3500
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 350))
    const probe = await probeLoopbackKernel(freshToken, 650)
    if (probe.reachable && probe.paired) {
      return {
        status: 'connected',
        mode: 'loopback',
        token: freshToken,
        toolchains: probe.toolchains,
        extensionInstalled: ext.installed,
        extensionId: ext.extensionId,
      }
    }
  }

  return {
    status: 'not_installed',
    token: freshToken,
    extensionInstalled: ext.installed,
    extensionId: ext.extensionId,
  }
}

export async function disconnectLocalKernel(
  token?: string
): Promise<{ stoppedDaemon: boolean }> {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(KERNEL_DISCONNECTED_STORAGE_KEY, '1')
    window.localStorage.removeItem(KERNEL_TOKEN_STORAGE_KEY)
  }

  if (!token || !token.trim()) {
    return { stoppedDaemon: false }
  }

  const ctrl = new AbortController()
  const timer = typeof window !== 'undefined' ? window.setTimeout(() => ctrl.abort(), 1000) : undefined
  try {
    const res = await fetch(`${LOOPBACK_URL}/shutdown`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-DIA-Runner-Token': token.trim(),
      },
      body: JSON.stringify({}),
      signal: ctrl.signal,
    })
    return { stoppedDaemon: res.ok }
  } catch {
    return { stoppedDaemon: false }
  } finally {
    if (timer !== undefined) window.clearTimeout(timer)
  }
}

/**
 * Strip basic TypeScript type annotations cleanly for in-browser Worker execution.
 */
function transpileSimpleTypeScript(tsCode: string): string {
  return tsCode
    .replace(/:\s*(?:number|string|boolean|any|void|unknown|never|object)(?:\[\])?(?=[,\)=;])/g, '')
    .replace(/:\s*(?:Array|Map|Set)<[^>]+>(?=[,\)=;])/g, '')
    .replace(/\binterface\s+\w+\s*\{[^}]*\}/g, '')
    .replace(/\btype\s+\w+\s*=\s*[^;\n]+;?/g, '')
    .replace(/\s+as\s+[A-Za-z0-9_<>\[\]| ]+/g, '')
}

/**
 * Transpile core DSA GDScript subset (func, var, const, for..in range, if/elif/else, print) to JS
 * so learners can run GDScript algorithms natively in their browser CPU Web Worker.
 */
function transpileGdscriptToJs(src: string): string {
  const lines = src.replace(/\r\n/g, '\n').split('\n')
  const out: string[] = [
    'const len = (x) => (Array.isArray(x) || typeof x === "string" ? x.length : Object.keys(x || {}).length);',
    'const str = (x) => String(x);',
    'const int = (x) => parseInt(x, 10);',
    'const float = (x) => parseFloat(x);',
    'const abs = Math.abs; const min = Math.min; const max = Math.max;',
    'const range = (a, b, s = 1) => { const r = []; const start = b === undefined ? 0 : a; const end = b === undefined ? a : b; for (let i = start; s > 0 ? i < end : i > end; i += s) r.push(i); return r; };',
    'if (!Array.prototype.append) Array.prototype.append = function(v) { this.push(v); };',
    'if (!Array.prototype.size) Array.prototype.size = function() { return this.length; };',
    'const print = (...args) => console.log(args.map((a) => (typeof a === "object" && a !== null ? JSON.stringify(a) : String(a))).join(""));',
  ]

  const indentStack = [0]

  const getIndent = (line: string) => {
    let n = 0
    for (const ch of line) {
      if (ch === ' ') n += 1
      else if (ch === '\t') n += 4
      else break
    }
    return n
  }

  for (const raw of lines) {
    const cleanComment = raw.replace(/#.*$/, '')
    const trimmed = cleanComment.trim()
    if (!trimmed) continue
    if (trimmed.startsWith('extends ') || trimmed.startsWith('class_name ')) continue

    const indent = getIndent(cleanComment)
    while (indentStack.length > 1 && indent < indentStack[indentStack.length - 1]) {
      indentStack.pop()
      out.push('}')
    }

    // Rewrite expressions cleanly
    let expr = trimmed
      .replace(/\band\b/g, '&&')
      .replace(/\bor\b/g, '||')
      .replace(/\bnot\s+/g, '!')
      .replace(/\bTrue\b|\btrue\b/g, 'true')
      .replace(/\bFalse\b|\bfalse\b/g, 'false')
      .replace(/\bnull\b/g, 'null')

    // Strip GDScript static parameter/return hints inside expressions
    expr = expr.replace(/:\s*(?:int|float|bool|String|Array|Dictionary|Variant)\b/g, '')

    const fnMatch = expr.match(/^func\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*(?:->\s*[A-Za-z_]\w*)?\s*:$/)
    if (fnMatch) {
      const fnName = fnMatch[1]
      const params = fnMatch[2]
      out.push(`function ${fnName}(${params}) {`)
      indentStack.push(indent + 1)
      continue
    }

    const forMatch = expr.match(/^for\s+([A-Za-z_]\w*)\s+in\s+(.+):$/)
    if (forMatch) {
      out.push(`for (const ${forMatch[1]} of ${forMatch[2]}) {`)
      indentStack.push(indent + 1)
      continue
    }

    const whileMatch = expr.match(/^while\s+(.+):$/)
    if (whileMatch) {
      out.push(`while (${whileMatch[1]}) {`)
      indentStack.push(indent + 1)
      continue
    }

    const ifMatch = expr.match(/^if\s+(.+):$/)
    if (ifMatch) {
      out.push(`if (${ifMatch[1]}) {`)
      indentStack.push(indent + 1)
      continue
    }

    const elifMatch = expr.match(/^elif\s+(.+):$/)
    if (elifMatch) {
      if (indentStack.length > 1 && indent <= indentStack[indentStack.length - 1]) {
        indentStack.pop()
        out.push('}')
      }
      out.push(`else if (${elifMatch[1]}) {`)
      indentStack.push(indent + 1)
      continue
    }

    if (expr === 'else:') {
      if (indentStack.length > 1 && indent <= indentStack[indentStack.length - 1]) {
        indentStack.pop()
        out.push('}')
      }
      out.push('else {')
      indentStack.push(indent + 1)
      continue
    }

    if (expr.startsWith('var ')) {
      expr = 'let ' + expr.slice(4)
    } else if (expr.startsWith('const ')) {
      expr = 'const ' + expr.slice(6)
    }

    if (expr === 'pass') continue
    out.push(expr + ';')
  }

  while (indentStack.length > 1) {
    indentStack.pop()
    out.push('}')
  }

  out.push('if (typeof _ready === "function") { _ready(); }')
  return out.join('\n')
}

async function runInBrowserWorker(
  jsCode: string,
  stdin: string,
  engineLabel: string,
  timeoutMs = 5000
): Promise<CodeRunResult> {
  const start = performance.now()
  const workerSource = `
    self.onmessage = function(ev) {
      const { code, input } = ev.data;
      const out = [];
      const err = [];
      const stdinLines = String(input || '').split(/\\r?\\n/);
      let linePtr = 0;
      const readLine = () => (linePtr < stdinLines.length ? stdinLines[linePtr++] : '');
      const readStdin = () => String(input || '');
      const fmt = (args) => args.map(a => typeof a === 'object' && a !== null ? JSON.stringify(a) : String(a)).join(' ');
      const fakeConsole = {
        log: (...a) => out.push(fmt(a)),
        info: (...a) => out.push(fmt(a)),
        warn: (...a) => err.push(fmt(a)),
        error: (...a) => err.push(fmt(a)),
      };
      try {
        const fn = new Function('console', 'readLine', 'readStdin', 'stdin', code);
        fn(fakeConsole, readLine, readStdin, String(input || ''));
        self.postMessage({ status: 'success', stdout: out.join('\\n'), stderr: err.join('\\n') });
      } catch (e) {
        self.postMessage({ status: 'runtime_error', stdout: out.join('\\n'), stderr: String(e && e.stack ? e.stack : e) });
      }
    };
  `
  const blob = new Blob([workerSource], { type: 'application/javascript' })
  const url = URL.createObjectURL(blob)

  return new Promise<CodeRunResult>((resolve) => {
    const worker = new Worker(url)
    const timer = setTimeout(() => {
      worker.terminate()
      URL.revokeObjectURL(url)
      resolve({
        status: 'timeout',
        stdout: '',
        stderr: `Execution exceeded ${timeoutMs / 1000}s limit in your browser CPU worker.`,
        runtimeMs: Math.round(performance.now() - start),
        engine: engineLabel,
      })
    }, timeoutMs)

    worker.onmessage = (ev) => {
      clearTimeout(timer)
      worker.terminate()
      URL.revokeObjectURL(url)
      resolve({
        status: ev.data.status || 'success',
        stdout: ev.data.stdout || '',
        stderr: ev.data.stderr || '',
        runtimeMs: Math.round(performance.now() - start),
        engine: engineLabel,
      })
    }

    worker.onerror = (ev) => {
      clearTimeout(timer)
      worker.terminate()
      URL.revokeObjectURL(url)
      resolve({
        status: 'runtime_error',
        stdout: '',
        stderr: ev.message || 'Worker execution failed',
        runtimeMs: Math.round(performance.now() - start),
        engine: engineLabel,
      })
    }

    worker.postMessage({ code: jsCode, input: stdin })
  })
}

async function runPythonPyodideWorker(
  pythonCode: string,
  stdin: string,
  timeoutMs = 20000
): Promise<CodeRunResult> {
  const start = performance.now()
  const workerSource = `
    let pyodideReady = null;
    async function ensurePyodide() {
      if (!pyodideReady) {
        importScripts('https://cdn.jsdelivr.net/pyodide/v0.26.2/full/pyodide.js');
        pyodideReady = loadPyodide({ indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.26.2/full/' });
      }
      return pyodideReady;
    }
    self.onmessage = async (ev) => {
      const { code, input } = ev.data;
      try {
        const pyodide = await ensurePyodide();
        pyodide.globals.set('__dia_stdin', String(input || ''));
        pyodide.globals.set('__dia_code', String(code || ''));
        const wrapped = \`
import io, sys, traceback
_out, _err = io.StringIO(), io.StringIO()
sys.stdin = io.StringIO(__dia_stdin)
sys.stdout = _out
sys.stderr = _err
_status = "success"
try:
    exec(compile(__dia_code, "<solution.py>", "exec"), {"__name__": "__main__"})
except Exception:
    _status = "runtime_error"
    traceback.print_exc()
(_status, _out.getvalue(), _err.getvalue())
\`;
        const res = await pyodide.runPythonAsync(wrapped);
        const arr = res.toJs();
        self.postMessage({ status: arr[0], stdout: arr[1], stderr: arr[2] });
      } catch (e) {
        self.postMessage({ status: 'unavailable', stdout: '', stderr: 'Browser Pyodide runtime error: ' + String(e) });
      }
    };
  `
  const blob = new Blob([workerSource], { type: 'application/javascript' })
  const url = URL.createObjectURL(blob)

  return new Promise<CodeRunResult>((resolve) => {
    const worker = new Worker(url)
    const timer = setTimeout(() => {
      worker.terminate()
      URL.revokeObjectURL(url)
      resolve({
        status: 'timeout',
        stdout: '',
        stderr: 'Python WASM runtime exceeded timeout.',
        runtimeMs: Math.round(performance.now() - start),
        engine: 'Browser WASM (Pyodide)',
      })
    }, timeoutMs)

    worker.onmessage = (ev) => {
      clearTimeout(timer)
      worker.terminate()
      URL.revokeObjectURL(url)
      resolve({
        status: ev.data.status || 'success',
        stdout: ev.data.stdout || '',
        stderr: ev.data.stderr || '',
        runtimeMs: Math.round(performance.now() - start),
        engine: 'Browser WASM (Pyodide)',
      })
    }

    worker.onerror = (ev) => {
      clearTimeout(timer)
      worker.terminate()
      URL.revokeObjectURL(url)
      resolve({
        status: 'unavailable',
        stdout: '',
        stderr: ev.message || 'Pyodide worker failed to initialize.',
        runtimeMs: Math.round(performance.now() - start),
        engine: 'Browser WASM (Pyodide)',
      })
    }

    worker.postMessage({ code: pythonCode, input: stdin })
  })
}

const WANDBOX_COMPILER_CANDIDATES: Record<string, string[]> = {
  cpp: ['gcc-head', 'gcc-13.2.0', 'gcc-12.3.0'],
  c: ['gcc-head-c', 'gcc-13.2.0-c', 'gcc-12.3.0-c'],
  rust: ['rust-1.100.0', 'rust-1.99.1', 'rust-1.98.1'],
  java: ['openjdk-jdk-22+36', 'openjdk-jdk-21+35'],
  go: ['go-1.27.4', 'go-1.26.11', 'go-1.25.14'],
  python: ['cpython-head', 'cpython-3.13.18'],
}

const WANDBOX_LANG_LABEL: Record<string, string> = {
  cpp: 'C++',
  c: 'C',
  rust: 'Rust',
  java: 'Java',
  go: 'Go',
  python: 'Python',
}

let cachedWandboxList: Array<{ name?: string; language?: string }> | null = null

async function resolveWandboxCompilers(language: EditorLanguage): Promise<string[]> {
  const defaults = WANDBOX_COMPILER_CANDIDATES[language] || []
  const targetLang = WANDBOX_LANG_LABEL[language]
  if (!targetLang) return defaults

  try {
    if (!cachedWandboxList) {
      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), 5000)
      try {
        const res = await fetch('https://wandbox.org/api/list.json', { signal: ctrl.signal })
        if (res.ok) {
          const parsed = await res.json()
          if (Array.isArray(parsed)) {
            cachedWandboxList = parsed
          }
        }
      } finally {
        clearTimeout(timer)
      }
    }
    if (cachedWandboxList) {
      const liveNames = cachedWandboxList
        .filter((item) => item?.language === targetLang && typeof item?.name === 'string')
        .map((item) => item.name as string)
      if (liveNames.length > 0) {
        return Array.from(new Set([...liveNames.slice(0, 3), ...defaults]))
      }
    }
  } catch {
    // Fall back to curated live defaults cleanly
  }
  return defaults
}

async function runViaWandboxFallback(
  language: EditorLanguage,
  sourceCode: string,
  stdin: string
): Promise<CodeRunResult> {
  const start = performance.now()
  const compilers = await resolveWandboxCompilers(language)
  if (compilers.length === 0) {
    return {
      status: 'unavailable',
      stdout: '',
      stderr:
        `Cloud compiler unavailable for ${language}. Click "Connect Kernel" above for 1-click native execution on your computer.`,
      runtimeMs: 0,
      engine: 'Local OS Kernel Companion',
    }
  }

  // Wandbox compiles Java sources inside prog.java, so `public class <Name>` fails filename checks
  const codeForWandbox =
    language === 'java'
      ? sourceCode.replace(/\bpublic\s+class\s+([A-Za-z_]\w*)/, 'class $1')
      : sourceCode

  let lastErr = 'network blocked or compiler busy'
  const attempts = compilers.slice(0, 2)

  for (const compiler of attempts) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 18000)
    try {
      const res = await fetch('https://wandbox.org/api/compile.json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl.signal,
        body: JSON.stringify({
          code: codeForWandbox,
          compiler,
          stdin,
        }),
      })
      if (!res.ok) {
        lastErr = `HTTP ${res.status} (${compiler})`
        continue
      }
      const data = await res.json()
      const stdout = data.program_output || ''
      const compErr = data.compiler_error || ''
      const progErr = data.program_error || ''
      const exitCode = Number(data.status ?? 0)
      return {
        status: compErr && exitCode !== 0 ? 'compilation_error' : exitCode === 0 ? 'success' : 'runtime_error',
        stdout,
        stderr: [compErr, progErr].filter(Boolean).join('\n'),
        runtimeMs: Math.round(performance.now() - start),
        engine: `Cloud Compiler Fallback (${compiler})`,
      }
    } catch (err: any) {
      lastErr = err?.name === 'AbortError' ? 'timeout (>18s)' : err?.message || 'network blocked'
    } finally {
      clearTimeout(timer)
    }
  }

  return {
    status: 'unavailable',
    stdout: '',
    stderr:
      `Cloud compiler unavailable (${lastErr}). Click "Connect Kernel" in the toolbar above to compile ${language} natively on your machine in 1 click (after the one-time 10s setup in User OS Kernel Bridge).`,
    runtimeMs: Math.round(performance.now() - start),
    engine: 'Local OS Kernel Companion',
  }
}

export async function runCodeLocally({
  language,
  sourceCode,
  stdin,
  localRunnerToken,
  allowCloudFallback = true,
  preferNativePipe = true,
}: {
  language: EditorLanguage
  sourceCode: string
  stdin: string
  localRunnerToken?: string
  allowCloudFallback?: boolean
  preferNativePipe?: boolean
}): Promise<CodeRunResult> {
  // Tier 2A (Zero-port priority): Chrome Extension Native Messaging OS Kernel Pipe
  if (preferNativePipe) {
    const nativeRes = await runViaNativeExtensionKernel(language, sourceCode, stdin)
    if (nativeRes) {
      return nativeRes
    }
  }

  // Tier 2B (When paired via 1-Click URI or Token): Loopback OS Kernel Companion
  if (localRunnerToken && localRunnerToken.trim()) {
    try {
      const res = await fetch(`${LOOPBACK_URL}/run`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-DIA-Runner-Token': localRunnerToken.trim(),
        },
        body: JSON.stringify({
          language,
          source_code: sourceCode,
          stdin,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        if (data.status !== 'unavailable') {
          return {
            status: data.status || 'success',
            stdout: data.stdout || '',
            stderr: data.stderr || '',
            runtimeMs: Number(data.runtime_ms || 0),
            engine: 'Local OS Kernel (127.0.0.1)',
          }
        }
      }
    } catch {
      // Local OS runner not active — continue to Tier 1 Browser CPU / WASM!
    }
  }

  // Tier 1: Native In-Browser User CPU Execution
  if (language === 'javascript') {
    return runInBrowserWorker(sourceCode, stdin, 'Browser CPU (JS Web Worker)')
  }
  if (language === 'typescript') {
    const compiled = transpileSimpleTypeScript(sourceCode)
    return runInBrowserWorker(compiled, stdin, 'Browser CPU (TS Web Worker)')
  }
  if (language === 'gdscript') {
    const compiled = transpileGdscriptToJs(sourceCode)
    return runInBrowserWorker(compiled, stdin, 'Browser CPU (GDScript Worker)')
  }
  if (language === 'python') {
    const pyRes = await runPythonPyodideWorker(sourceCode, stdin)
    if (pyRes.status !== 'unavailable') {
      return pyRes
    }
    if (allowCloudFallback) {
      return runViaWandboxFallback('python', sourceCode, stdin)
    }
    return pyRes
  }

  // Tier 3: Compiled Languages (C++, C, Rust, Java, Go)
  if (allowCloudFallback) {
    return runViaWandboxFallback(language, sourceCode, stdin)
  }

  return {
    status: 'unavailable',
    stdout: '',
    stderr: `Local OS Kernel is not connected and Cloud Fallback is off. Click "Connect Kernel" above for 1-click native compilation, or enable Wandbox Cloud Fallback inside the User OS Kernel Bridge tab.`,
    runtimeMs: 0,
    engine: 'Local OS Kernel Companion',
  }
}

export function buildJudgeSubmitUrl(platform?: string | null, problemUrl?: string | null): string {
  const plat = (platform || '').toLowerCase()
  const url = (problemUrl || '').trim()

  if (plat === 'codeforces' && url) {
    const mContest = url.match(/\/(?:contest|gym)\/(\d+)\/problem\/([A-Za-z0-9]+)/i)
    if (mContest) {
      return `https://codeforces.com/contest/${mContest[1]}/submit?submittedProblemIndex=${mContest[2].toUpperCase()}`
    }
    const mSet = url.match(/\/problemset\/problem\/(\d+)\/([A-Za-z0-9]+)/i)
    if (mSet) {
      return `https://codeforces.com/problemset/submit?submittedProblemCode=${mSet[1]}${mSet[2].toUpperCase()}`
    }
  }
  if (plat === 'codechef' && url) {
    const mCc = url.match(/\/problems\/([A-Za-z0-9_]+)/i)
    if (mCc) {
      return `https://www.codechef.com/submit/${mCc[1].toUpperCase()}`
    }
  }
  return url || '#'
}

export interface StressCaseItem {
  label: string
  stdin: string
  status: CodeRunResult['status']
  runtimeMs: number
  stdout: string
  stderr: string
}

export interface ComplexityBenchmarkResult {
  points: Array<{ n: number; runtimeMs: number; status: string }>
  estimatedClass: string
  tleRisk: string
}

const DEFAULT_EDGE_CASES: Array<{ label: string; stdin: string }> = [
  { label: 'Empty input', stdin: '' },
  { label: 'Single zero', stdin: '1\n0\n' },
  { label: 'Negatives', stdin: '5\n-10 -3 -1 -7 -2\n' },
  { label: 'Sorted ascending', stdin: '6\n1 2 3 4 5 6\n' },
  { label: 'Reverse sorted / duplicates', stdin: '6\n9 9 5 5 1 1\n' },
]

export async function runBoundaryStressSuite({
  language,
  sourceCode,
  localRunnerToken,
  allowCloudFallback = true,
  preferNativePipe = true,
}: {
  language: EditorLanguage
  sourceCode: string
  localRunnerToken?: string
  allowCloudFallback?: boolean
  preferNativePipe?: boolean
}): Promise<StressCaseItem[]> {
  const results: StressCaseItem[] = []
  for (const tc of DEFAULT_EDGE_CASES) {
    const res = await runCodeLocally({
      language,
      sourceCode,
      stdin: tc.stdin,
      localRunnerToken,
      allowCloudFallback,
      preferNativePipe,
    })
    results.push({
      label: tc.label,
      stdin: tc.stdin.replace(/\n/g, ' '),
      status: res.status,
      runtimeMs: res.runtimeMs,
      stdout: res.stdout.slice(0, 120),
      stderr: res.stderr.slice(0, 160),
    })
  }
  return results
}

export async function profileEmpiricalComplexity({
  language,
  sourceCode,
  localRunnerToken,
  allowCloudFallback = false,
  preferNativePipe = true,
}: {
  language: EditorLanguage
  sourceCode: string
  localRunnerToken?: string
  allowCloudFallback?: boolean
  preferNativePipe?: boolean
}): Promise<ComplexityBenchmarkResult> {
  const sizes = [25, 100, 400, 1200]
  const points: Array<{ n: number; runtimeMs: number; status: string }> = []

  for (const n of sizes) {
    const arr = Array.from({ length: n }, (_, i) => ((i * 17) % 997) - 300).join(' ')
    const stdin = `${n}\n${arr}\n`
    const res = await runCodeLocally({
      language,
      sourceCode,
      stdin,
      localRunnerToken,
      allowCloudFallback,
      preferNativePipe,
    })
    points.push({ n, runtimeMs: res.runtimeMs, status: res.status })
  }

  const first = Math.max(1, points[0]?.runtimeMs || 1)
  const last = Math.max(1, points[points.length - 1]?.runtimeMs || 1)
  const ratio = last / first
  let estimatedClass = 'O(1) / O(N) fast linear'
  let tleRisk = 'Low'
  if (points.some((p) => p.status === 'timeout')) {
    estimatedClass = 'O(N^2+) / Timeout Risk'
    tleRisk = 'High (TLE on small batch)'
  } else if (ratio > 25 && last > 80) {
    estimatedClass = 'Superlinear ~ O(N log N) or O(N^2)'
    tleRisk = last > 300 ? 'Medium (check N <= 10^5)' : 'Low'
  }
  return { points, estimatedClass, tleRisk }
}
