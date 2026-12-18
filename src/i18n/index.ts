import { fa, type Dictionary } from './fa'
import { en } from './en'

export type { Dictionary }
export type Locale = 'fa' | 'en'

export const LOCALE_COOKIE = 'rs_locale'
export const DEFAULT_LOCALE: Locale = 'fa'

const DICTIONARIES: Record<Locale, Dictionary> = { fa, en }

export function getDictionary(locale: Locale): Dictionary {
  return DICTIONARIES[locale]
}

export function dirFor(locale: Locale): 'rtl' | 'ltr' {
  return locale === 'fa' ? 'rtl' : 'ltr'
}

export function resolveLocale(value: string | undefined | null): Locale {
  return value === 'en' ? 'en' : DEFAULT_LOCALE
}

export function interpolate(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? `{${key}}`)
}
