'use client'

import React, { useRef } from 'react'

interface MotionCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode
  className?: string
}

/**
 * Node / Info Card with mouse-tracking blurred glowing DP tiles strictly underneath
 * a frosted protective surface so foreground text and code are NEVER disrupted.
 */
export function MotionCard({ children, className = '', ...rest }: MotionCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null)

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    const el = cardRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    const nx = (x / Math.max(1, rect.width) - 0.5) * 2
    const ny = (y / Math.max(1, rect.height) - 0.5) * 2
    el.style.setProperty('--mx', `${x}px`)
    el.style.setProperty('--my', `${y}px`)
    el.style.setProperty('--nx', nx.toFixed(3))
    el.style.setProperty('--ny', ny.toFixed(3))
  }

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      className={`dia-motion-card rounded-xl ${className}`}
      {...rest}
    >
      <div aria-hidden="true" className="dia-motion-card-tiles" />
      <div aria-hidden="true" className="dia-motion-card-veil" />
      <div className="dia-motion-card-content h-full">{children}</div>
    </div>
  )
}
