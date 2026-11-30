'use client'

import Link from 'next/link'

export function Button({
  children,
  className = '',
  variant = 'primary',
  size = 'md',
  disabled = false,
  type = 'button',
  href,
  ...props
}: {
  children: React.ReactNode
  className?: string
  variant?: 'primary' | 'outline' | 'ghost'
  size?: 'sm' | 'md' | 'lg'
  disabled?: boolean
  type?: 'button' | 'submit' | 'reset'
  href?: string
  [key: string]: unknown
}) {
  const base =
    'inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition-all duration-150 disabled:opacity-50 disabled:pointer-events-none active:scale-[0.98]'
  const variants = {
    primary:
      'bg-[var(--dia-accent-strong)] text-[var(--dia-accent-fg)] hover:brightness-110 shadow-sm border border-[var(--dia-border)]',
    outline:
      'border border-[var(--dia-border)] bg-[var(--dia-sub)] text-[var(--dia-fg)] hover:border-[var(--dia-accent)]',
    ghost:
      'text-[var(--dia-muted)] hover:text-[var(--dia-fg)] hover:bg-[var(--dia-sub)]',
  }
  const sizes = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-6 py-3 text-base',
  }

  if (href) {
    return (
      <Link
        href={href}
        className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
        {...props}
      >
        {children}
      </Link>
    )
  }

  return (
    <button
      type={type}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  )
}
