'use client'

import Link from 'next/link'

export function Button({
  children,
  className = '',
  variant = 'primary',
  size = 'md',
  disabled = false,
  asChild = false,
  ...props
}: {
  children: React.ReactNode
  className?: string
  variant?: 'primary' | 'outline' | 'ghost'
  size?: 'sm' | 'md' | 'lg'
  disabled?: boolean
  asChild?: boolean
  [key: string]: unknown
}) {
  const base = 'rounded-md font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none'
  const variants = {
    primary: 'bg-blue-600 text-white hover:bg-blue-700 disabled:bg-gray-300',
    outline: 'border border-gray-300 text-gray-700 hover:bg-gray-100 disabled:bg-gray-100',
    ghost: 'text-gray-600 hover:bg-gray-100 disabled:bg-gray-100',
  }
  const sizes = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-6 py-3 text-base',
  }

  const Comp: any = asChild ? Link : 'button'

  if (asChild) {
    return (
      <Comp className={`${base} ${variants[variant]} ${sizes[size]} ${className}`} {...props}>
        {children}
      </Comp>
    )
  }

  return (
    <Comp
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      disabled={disabled}
      {...props}
    >
      {children}
    </Comp>
  )
}
