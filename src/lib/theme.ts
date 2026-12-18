export type ThemePreference = 'auto' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

export const THEME_COOKIE = 'rs_theme'
export const DAY_START = 6
export const NIGHT_START = 18

export function resolveTheme(pref: ThemePreference, hour: number): ResolvedTheme {
  if (pref === 'light' || pref === 'dark') return pref
  return hour >= DAY_START && hour < NIGHT_START ? 'light' : 'dark'
}

export function resolveThemePreference(value: string | undefined | null): ThemePreference {
  return value === 'light' || value === 'dark' || value === 'auto' ? value : 'auto'
}
