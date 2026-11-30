'use client'

import React, { createContext, useContext, useEffect, useState } from 'react'

export type DiaTheme = 'arena' | 'vellum'

interface ThemeContextValue {
  theme: DiaTheme
  toggleTheme: () => void
  setTheme: (t: DiaTheme) => void
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'arena',
  toggleTheme: () => {},
  setTheme: () => {},
})

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<DiaTheme>('arena')

  useEffect(() => {
    const saved = window.localStorage.getItem('dia_theme') as DiaTheme | null
    const initial: DiaTheme = saved === 'vellum' ? 'vellum' : 'arena'
    setThemeState(initial)
    document.documentElement.classList.toggle('theme-vellum', initial === 'vellum')
    document.documentElement.dataset.diaTheme = initial
  }, [])

  const setTheme = (next: DiaTheme) => {
    setThemeState(next)
    window.localStorage.setItem('dia_theme', next)
    document.documentElement.classList.toggle('theme-vellum', next === 'vellum')
    document.documentElement.dataset.diaTheme = next
    window.dispatchEvent(new CustomEvent('dia-theme-change', { detail: next }))
  }

  const toggleTheme = () => {
    setTheme(theme === 'arena' ? 'vellum' : 'arena')
  }

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useDiaTheme() {
  return useContext(ThemeContext)
}
