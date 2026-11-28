import { createContext, useCallback, useEffect, useMemo, useState } from 'react'

const KEY = 'worksync-theme'

export const ThemeContext = createContext({ theme: 'light', toggle: () => {} })

// Light by default; user choice is persisted.
export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light' } catch { return 'light' }
  })

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    try { localStorage.setItem(KEY, theme) } catch { /* ignore */ }
  }, [theme])

  const toggle = useCallback(() => {
    const el = document.documentElement
    el.classList.add('theme-transition')
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'))
    setTimeout(() => el.classList.remove('theme-transition'), 350)
  }, [])

  const value = useMemo(() => ({ theme, toggle }), [theme, toggle])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
