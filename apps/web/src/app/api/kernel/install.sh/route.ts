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

  const script = `#!/bin/sh
# DIA Local OS Kernel One-Time Installer (macOS / Linux - User Scope)
set -e

PY_BIN=""
if command -v python3 >/dev/null 2>&1; then
  PY_BIN="python3"
elif command -v python >/dev/null 2>&1; then
  VER="$(python -c 'import sys; print(sys.version_info[0])' 2>/dev/null || echo 0)"
  if [ "$VER" = "3" ]; then
    PY_BIN="python"
  fi
fi

if [ -z "$PY_BIN" ]; then
  echo "Error: Python 3.8+ is required to install the DIA Local OS Kernel." >&2
  echo "Install python3 using Homebrew (brew install python) or your distro package manager." >&2
  exit 1
fi

INSTALL_DIR="$HOME/.local/share/dia-kernel"
mkdir -p "$INSTALL_DIR"
DEST="$INSTALL_DIR/dia_local_runner.py"
URL="${origin}/kernel/dia_local_runner.py"

echo "Downloading DIA Local OS Kernel from $URL ..."
if command -v curl >/dev/null 2>&1; then
  curl -fsSL "$URL" -o "$DEST"
elif command -v wget >/dev/null 2>&1; then
  wget -qO "$DEST" "$URL"
else
  "$PY_BIN" -c "import urllib.request, sys; urllib.request.urlretrieve(sys.argv[1], sys.argv[2])" "$URL" "$DEST"
fi

chmod +x "$DEST"
${extId ? `"$PY_BIN" "$DEST" --install --extension-id "${extId}"` : `"$PY_BIN" "$DEST" --install`}

echo ""
echo "Done! Return to DIA (${origin}) and click 'Connect Kernel'."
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
