import { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

const EXT_ID_RE = /^[a-p]{32}$/

function safeOrigin(req: NextRequest): string {
  const origin = req.nextUrl.origin
  if (/^https?:\/\/[A-Za-z0-9.:-]+$/.test(origin)) {
    return origin
  }
  return 'https://dia-three-gray.vercel.app'
}

export async function GET(req: NextRequest) {
  const origin = safeOrigin(req)
  const rawExt = (req.nextUrl.searchParams.get('extId') || '').trim()
  const extId = EXT_ID_RE.test(rawExt) ? rawExt : ''

  const script = `# DIA Local OS Kernel One-Time Installer (Windows PowerShell - No Admin Needed)
$ErrorActionPreference = "Stop"

$pyCmd = $null
$pyArgs = @()
if (Get-Command py -ErrorAction SilentlyContinue) {
  try {
    & py -3 --version | Out-Null
    $pyCmd = "py"
    $pyArgs = @("-3")
  } catch {}
}
if (-not $pyCmd -and (Get-Command python -ErrorAction SilentlyContinue)) {
  try {
    $ver = & python -c "import sys; print(sys.version_info[0])" 2>$null
    if ($ver -eq "3") { $pyCmd = "python" }
  } catch {}
}
if (-not $pyCmd -and (Get-Command python3 -ErrorAction SilentlyContinue)) {
  $pyCmd = "python3"
}

if (-not $pyCmd) {
  Write-Host "Python 3.8+ is required to install the DIA Local OS Kernel." -ForegroundColor Red
  Write-Host "Install Python via: winget install Python.Python.3.12" -ForegroundColor Yellow
  exit 1
}

$installDir = Join-Path $env:LOCALAPPDATA "DIAKernel"
New-Item -ItemType Directory -Force -Path $installDir | Out-Null
$dest = Join-Path $installDir "dia_local_runner.py"
$downloadUrl = "${origin}/kernel/dia_local_runner.py"

Write-Host "Downloading DIA Local OS Kernel from $downloadUrl ..." -ForegroundColor Cyan
Invoke-WebRequest -UseBasicParsing -Uri $downloadUrl -OutFile $dest

$installArgs = @() + $pyArgs + @($dest, "--install")
${extId ? `$installArgs += @("--extension-id", "${extId}")` : '# No extension ID passed; skipping optional Native Messaging manifest'}
& $pyCmd @installArgs

Write-Host ""
Write-Host "Done! Return to DIA (${origin}) and click 'Connect Kernel'." -ForegroundColor Green
`

  return new Response(script, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
