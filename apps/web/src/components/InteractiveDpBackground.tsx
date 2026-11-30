'use client'

import { useEffect, useRef } from 'react'

const DSA_TOKENS = [
  'dp[i][j]',
  'O(1)',
  'O(n)',
  'L→R',
  'min()',
  'max()',
  'BFS',
  'DFS',
  'heap',
  'AC ✓',
  'memo',
  'mid',
]

const POOKIE_TOKENS = [
  'dp[i][j]',
  'O(1)',
  '✿ AC',
  'O(n)',
  'L→R',
  'BFS',
  'heap',
  '♡ win',
  'memo',
  'mid',
]

/**
 * Mouse-motion-ONLY DP Matrix Background (Zero autonomous animation).
 * Supports all 3 themes:
 * - "arena": Rust DP Matrix Arena (#0C0C0F + molten copper/emerald elevating 3D tiles)
 * - "vellum": Oxide Spec Vellum (#F5F1E8 + raw iron & terracotta CAD tiles)
 * - "rose-pine": Rosé'n Pine (#0B080F Pink & Black + sakura pink & pine-mint elevating tiles)
 */
export function InteractiveDpBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const CELL = 54
    let cols = 0
    let rows = 0
    let energies = new Float32Array(0)
    let mouseX = -9999
    let mouseY = -9999
    let mouseMoving = false
    let rafId = 0
    let rafRunning = false
    let idleTimer: ReturnType<typeof setTimeout> | null = null

    const startLoop = () => {
      if (!rafRunning) {
        rafRunning = true
        rafId = window.requestAnimationFrame(draw)
      }
    }

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = window.innerWidth
      const h = window.innerHeight
      canvas.width = Math.floor(w * dpr)
      canvas.height = Math.floor(h * dpr)
      canvas.style.width = `${w}px`
      canvas.style.height = `${h}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      cols = Math.ceil(w / CELL) + 1
      rows = Math.ceil(h / CELL) + 1
      energies = new Float32Array(cols * rows)
      startLoop()
    }

    const onMouseMove = (e: MouseEvent) => {
      mouseX = e.clientX
      mouseY = e.clientY
      mouseMoving = true
      if (idleTimer) clearTimeout(idleTimer)
      idleTimer = setTimeout(() => {
        mouseMoving = false
      }, 750)
      startLoop()
    }

    const onMouseLeave = () => {
      mouseMoving = false
      mouseX = -9999
      mouseY = -9999
      if (idleTimer) clearTimeout(idleTimer)
      startLoop()
    }

    const draw = () => {
      const w = window.innerWidth
      const h = window.innerHeight
      const isVellum = document.documentElement.classList.contains('theme-vellum')
      const isRosePine = document.documentElement.classList.contains('theme-rose-pine')

      ctx.clearRect(0, 0, w, h)

      const radius = 148
      let maxEnergy = 0

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c
          const x = c * CELL
          const y = r * CELL
          const cx = x + CELL * 0.5
          const cy = y + CELL * 0.5

          let target = 0
          if (mouseMoving) {
            const dx = cx - mouseX
            const dy = cy - mouseY
            const dist = Math.sqrt(dx * dx + dy * dy)
            if (dist < radius) {
              const norm = 1 - dist / radius
              target = norm * norm
            }
          }

          const current = energies[idx]
          const speed = target > current ? 0.26 : 0.09
          const next = current + (target - current) * speed
          const e = next < 0.004 ? 0 : next
          energies[idx] = e
          if (e > maxEnergy) maxEnergy = e

          // Base calm grid cell outline
          ctx.strokeStyle = isVellum
            ? 'rgba(20, 18, 16, 0.06)'
            : isRosePine
              ? 'rgba(255, 107, 169, 0.065)'
              : 'rgba(249, 115, 22, 0.055)'
          ctx.lineWidth = 1
          ctx.strokeRect(x, y, CELL, CELL)

          if (e > 0.02) {
            const lift = e * 12
            const pad = 3
            const tx = x + pad
            const ty = y + pad - lift
            const tw = CELL - pad * 2
            const th = CELL - pad * 2

            // Extruded pedestal shadow
            if (isVellum) {
              ctx.fillStyle = `rgba(20, 18, 16, ${(0.13 * e).toFixed(3)})`
              ctx.fillRect(tx + 3, y + pad + 2, tw, th)
            } else if (isRosePine) {
              ctx.fillStyle = `rgba(190, 24, 93, ${(0.34 * e).toFixed(3)})`
              ctx.fillRect(tx, ty + th, tw, Math.max(2, lift * 0.65))
            } else {
              ctx.fillStyle = `rgba(124, 45, 18, ${(0.36 * e).toFixed(3)})`
              ctx.fillRect(tx, ty + th, tw, Math.max(2, lift * 0.65))
            }

            // Elevated top face
            if (isVellum) {
              ctx.fillStyle = `rgba(255, 248, 235, ${(0.55 + 0.4 * e).toFixed(3)})`
              ctx.fillRect(tx, ty, tw, th)
              ctx.strokeStyle = `rgba(194, 65, 12, ${(0.35 + 0.6 * e).toFixed(3)})`
              ctx.lineWidth = 1.5
              ctx.strokeRect(tx, ty, tw, th)
            } else if (isRosePine) {
              const isPineMint = (r + c) % 5 === 0
              ctx.fillStyle = isPineMint
                ? `rgba(110, 231, 183, ${(0.08 + 0.22 * e).toFixed(3)})`
                : `rgba(255, 107, 169, ${(0.10 + 0.26 * e).toFixed(3)})`
              ctx.fillRect(tx, ty, tw, th)
              ctx.strokeStyle = isPineMint
                ? `rgba(110, 231, 183, ${(0.35 + 0.6 * e).toFixed(3)})`
                : `rgba(255, 107, 169, ${(0.38 + 0.6 * e).toFixed(3)})`
              ctx.lineWidth = 1.4
              ctx.strokeRect(tx, ty, tw, th)
            } else {
              const isEmeraldTile = (r + c) % 5 === 0
              ctx.fillStyle = isEmeraldTile
                ? `rgba(16, 185, 129, ${(0.08 + 0.22 * e).toFixed(3)})`
                : `rgba(234, 88, 12, ${(0.1 + 0.26 * e).toFixed(3)})`
              ctx.fillRect(tx, ty, tw, th)
              ctx.strokeStyle = isEmeraldTile
                ? `rgba(52, 211, 153, ${(0.3 + 0.58 * e).toFixed(3)})`
                : `rgba(251, 146, 60, ${(0.34 + 0.58 * e).toFixed(3)})`
              ctx.lineWidth = 1.3
              ctx.strokeRect(tx, ty, tw, th)
            }

            if (e > 0.3) {
              const bank = isRosePine ? POOKIE_TOKENS : DSA_TOKENS
              const token = bank[(r * 7 + c * 3) % bank.length]
              ctx.font = '600 9px ui-monospace, monospace'
              ctx.fillStyle = isVellum
                ? `rgba(154, 52, 18, ${(0.75 * e).toFixed(3)})`
                : isRosePine
                  ? `rgba(251, 207, 232, ${(0.88 * e).toFixed(3)})`
                  : `rgba(253, 186, 116, ${(0.82 * e).toFixed(3)})`
              ctx.fillText(token, tx + 5, ty + th * 0.58)
            }
          }
        }
      }

      if (mouseMoving || maxEnergy > 0) {
        rafId = window.requestAnimationFrame(draw)
      } else {
        rafRunning = false
      }
    }

    resize()
    window.addEventListener('resize', resize)
    window.addEventListener('mousemove', onMouseMove, { passive: true })
    window.addEventListener('mouseleave', onMouseLeave)

    const themeObserver = new MutationObserver(() => startLoop())
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-dia-theme'],
    })

    return () => {
      window.cancelAnimationFrame(rafId)
      if (idleTimer) clearTimeout(idleTimer)
      themeObserver.disconnect()
      window.removeEventListener('resize', resize)
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseleave', onMouseLeave)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="dp-matrix-canvas"
      className="fixed inset-0 z-0 pointer-events-none"
    />
  )
}
