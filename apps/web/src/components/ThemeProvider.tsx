'use client'

import React, { createContext, useContext, useEffect, useState } from 'react'

export type DiaTheme = 'arena' | 'vellum' | 'rose-pine'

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

function applyThemeClasses(next: DiaTheme) {
  const root = document.documentElement
  root.classList.toggle('theme-vellum', next === 'vellum')
  root.classList.toggle('theme-rose-pine', next === 'rose-pine')
  root.dataset.diaTheme = next
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<DiaTheme>('arena')

  useEffect(() => {
    const saved = window.localStorage.getItem('dia_theme') as DiaTheme | null
    const initial: DiaTheme =
      saved === 'vellum' || saved === 'rose-pine' || saved === 'arena' ? saved : 'arena'
    setThemeState(initial)
    applyThemeClasses(initial)
  }, [])

  const setTheme = (next: DiaTheme) => {
    setThemeState(next)
    window.localStorage.setItem('dia_theme', next)
    applyThemeClasses(next)
    window.dispatchEvent(new CustomEvent('dia-theme-change', { detail: next }))
  }

  const toggleTheme = () => {
    setTheme(theme === 'vellum' ? 'arena' : 'vellum')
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
