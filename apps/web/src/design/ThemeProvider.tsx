import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import type { Locale, Theme, ThemePreference } from "./tokens"

const THEME_KEY = "amanak.theme"
const LOCALE_KEY = "amanak.locale"

type ThemeContextValue = {
  /** Resolved theme actually applied (light/dark). */
  theme: Theme
  /** User preference: light/dark/system. */
  themePreference: ThemePreference
  locale: Locale
  /** Set preference (light/dark/system). */
  setTheme: (t: ThemePreference) => void
  setThemePreference: (t: ThemePreference) => void
  setLocale: (l: Locale) => void
  /** Cycles light -> dark -> system -> light. */
  toggleTheme: () => void
  toggleLocale: () => void
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined)

function getSystemTheme(): Theme {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return "dark"
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
}

function readThemePreference(): ThemePreference {
  if (typeof localStorage === "undefined") return "system"
  const v = localStorage.getItem(THEME_KEY)
  if (v === "light" || v === "dark" || v === "system") return v
  return "system"
}

function resolveTheme(pref: ThemePreference): Theme {
  return pref === "system" ? getSystemTheme() : pref
}

function readLocale(): Locale {
  if (typeof localStorage === "undefined") return "ar"
  const v = localStorage.getItem(LOCALE_KEY)
  return v === "ar" || v === "en" ? v : "ar"
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [themePreference, setThemePreferenceState] = useState<ThemePreference>(readThemePreference)
  const [systemTheme, setSystemTheme] = useState<Theme>(getSystemTheme)
  const [locale, setLocaleState] = useState<Locale>(readLocale)

  const theme = themePreference === "system" ? systemTheme : themePreference

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return
    const mql = window.matchMedia("(prefers-color-scheme: dark)")
    const onChange = (e: MediaQueryListEvent | MediaQueryList) => {
      setSystemTheme(e.matches ? "dark" : "light")
    }
    // sync initial
    setSystemTheme(mql.matches ? "dark" : "light")
    if (typeof mql.addEventListener === "function") {
      mql.addEventListener("change", onChange as EventListener)
      return () => mql.removeEventListener("change", onChange as EventListener)
    }
    // Safari < 14 fallback
    // @ts-ignore
    mql.addListener(onChange)
    // @ts-ignore
    return () => mql.removeListener(onChange)
  }, [])

  useEffect(() => {
    const el = document.documentElement
    el.setAttribute("data-theme", theme)
    el.setAttribute("data-theme-preference", themePreference)
    try {
      localStorage.setItem(THEME_KEY, themePreference)
    } catch {
      /* storage unavailable */
    }
  }, [theme, themePreference])

  useEffect(() => {
    const el = document.documentElement
    el.setAttribute("lang", locale)
    el.setAttribute("dir", locale === "ar" ? "rtl" : "ltr")
    try {
      localStorage.setItem(LOCALE_KEY, locale)
    } catch {
      /* storage unavailable */
    }
  }, [locale])

  const setThemePreference = useCallback((t: ThemePreference) => setThemePreferenceState(t), [])
  const setTheme = useCallback((t: ThemePreference) => setThemePreferenceState(t), [])
  const setLocale = useCallback((l: Locale) => setLocaleState(l), [])
  const toggleTheme = useCallback(() => {
    setThemePreferenceState((t) => (t === "light" ? "dark" : t === "dark" ? "system" : "light"))
  }, [])
  const toggleLocale = useCallback(() => setLocaleState((l) => (l === "ar" ? "en" : "ar")), [])

  const value = useMemo(
    () => ({ theme, themePreference, locale, setTheme, setThemePreference, setLocale, toggleTheme, toggleLocale }),
    [theme, themePreference, locale, setTheme, setThemePreference, setLocale, toggleTheme, toggleLocale],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider")
  return ctx
}
