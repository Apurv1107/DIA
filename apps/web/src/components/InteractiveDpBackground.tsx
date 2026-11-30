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

/**
 * Mouse-motion-sensitive DP Matrix Background.
 * - Dark mode ("arena"): Rust DP Matrix Arena (#0C0C0F + molten copper/emerald elevating 3D tiles)
 * - Light mode ("vellum"): Oxide Spec Vellum (#F5F1E8 + raw iron & burnt terracotta elevating CAD tiles)
 * Uses global window mouse coordinates while keeping `pointer-events: none` so clicks are never blocked.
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
    let mouseActive = false
    let rafId = 0
    let tick = 0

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
    }

    const onMouseMove = (e: MouseEvent) => {
      mouseX = e.clientX
      mouseY = e.clientY
      mouseActive = true
    }

    const onMouseLeave = () => {
      mouseActive = false
      mouseX = -9999
      mouseY = -9999
    }

    resize()
    window.addEventListener('resize', resize)
    window.addEventListener('mousemove', onMouseMove, { passive: true })
    window.addEventListener('mouseleave', onMouseLeave)

    const draw = () => {
      const w = window.innerWidth
      const h = window.innerHeight
      const isVellum = document.documentElement.classList.contains('theme-vellum')
      tick += 0.02

      ctx.clearRect(0, 0, w, h)

      // Subtle autonomous wave pulse so the DP grid breathes gently even before mouse moves
      const autoCol = (Math.sin(tick * 0.55) * 0.4 + 0.5) * cols
      const autoRow = (Math.cos(tick * 0.42) * 0.4 + 0.5) * rows

      const radius = 155

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c
          const x = c * CELL
          const y = r * CELL
          const cx = x + CELL * 0.5
          const cy = y + CELL * 0.5

          let target = 0
          if (mouseActive) {
            const dx = cx - mouseX
            const dy = cy - mouseY
            const dist = Math.sqrt(dx * dx + dy * dy)
            if (dist < radius) {
              const norm = 1 - dist / radius
              target = norm * norm
            }
          }

          // Gentle ambient DP cell ripple
          const adx = c - autoCol
          const ady = r - autoRow
          const adist = Math.sqrt(adx * adx + ady * ady)
          if (adist < 2.2) {
            target = Math.max(target, (1 - adist / 2.2) * 0.24)
          }

          // Smooth spring interpolation: snappy rise, smooth decay
          const current = energies[idx]
          const speed = target > current ? 0.24 : 0.075
          const next = current + (target - current) * speed
          energies[idx] = next < 0.004 ? 0 : next

          // Draw base grid cell outline
          ctx.strokeStyle = isVellum
            ? 'rgba(20, 18, 16, 0.065)'
            : 'rgba(249, 115, 22, 0.065)'
          ctx.lineWidth = 1
          ctx.strokeRect(x, y, CELL, CELL)

          // Draw elevated selected tile when energy > 0.02
          const e = energies[idx]
          if (e > 0.02) {
            const lift = e * 13 // Tile rises upward smoothly!
            const pad = 3
            const tx = x + pad
            const ty = y + pad - lift
            const tw = CELL - pad * 2
            const th = CELL - pad * 2

            // 1. Extruded 3D side pedestal / shadow beneath elevated tile
            if (isVellum) {
              ctx.fillStyle = `rgba(20, 18, 16, ${(0.14 * e).toFixed(3)})`
              ctx.fillRect(tx + 3, y + pad + 2, tw, th)
            } else {
              ctx.fillStyle = `rgba(124, 45, 18, ${(0.38 * e).toFixed(3)})`
              ctx.fillRect(tx, ty + th, tw, Math.max(2, lift * 0.65))
            }

            // 2. Elevated tile top face
            if (isVellum) {
              ctx.fillStyle = `rgba(255, 248, 235, ${(0.55 + 0.4 * e).toFixed(3)})`
              ctx.fillRect(tx, ty, tw, th)
              ctx.strokeStyle = `rgba(194, 65, 12, ${(0.35 + 0.6 * e).toFixed(3)})`
              ctx.lineWidth = 1.5
              ctx.strokeRect(tx, ty, tw, th)
            } else {
              const isEmeraldTile = (r + c) % 5 === 0
              ctx.fillStyle = isEmeraldTile
                ? `rgba(16, 185, 129, ${(0.08 + 0.22 * e).toFixed(3)})`
                : `rgba(234, 88, 12, ${(0.1 + 0.28 * e).toFixed(3)})`
              ctx.fillRect(tx, ty, tw, th)
              ctx.strokeStyle = isEmeraldTile
                ? `rgba(52, 211, 153, ${(0.3 + 0.6 * e).toFixed(3)})`
                : `rgba(251, 146, 60, ${(0.35 + 0.6 * e).toFixed(3)})`
              ctx.lineWidth = 1.3
              ctx.strokeRect(tx, ty, tw, th)
            }

            // 3. Crisp micro DSA token inside strongly elevated tiles
            if (e > 0.28) {
              const token = DSA_TOKENS[(r * 7 + c * 3) % DSA_TOKENS.length]
              ctx.font = '600 9px monospace'
              ctx.fillStyle = isVellum
                ? `rgba(154, 52, 18, ${(0.75 * e).toFixed(3)})`
                : `rgba(253, 186, 116, ${(0.82 * e).toFixed(3)})`
              ctx.fillText(token, tx + 5, ty + th * 0.58)
            }
          }
        }
      }

      rafId = window.requestAnimationFrame(draw)
    }

    rafId = window.requestAnimationFrame(draw)

    return () => {
      window.cancelAnimationFrame(rafId)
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
