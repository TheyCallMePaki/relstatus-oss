import type { Locale } from '@/i18n'

const TEHRAN = 'Asia/Tehran'

/**
 * Money is whole toman. Grouped with Latin digits in both languages — the UI
 * never shows Persian digits.
 */
export function formatToman(toman: number): string {
  return new Intl.NumberFormat('en-US').format(Math.round(toman))
}

/**
 * Jalali for Persian, Gregorian for English, Latin digits either way.
 * Formatted on the server so client and server never disagree on the string.
 */
export function formatDate(date: Date, locale: Locale): string {
  const options: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: TEHRAN,
  }
  const tag = locale === 'fa' ? 'fa-IR-u-ca-persian-nu-latn' : 'en-GB'
  return new Intl.DateTimeFormat(tag, options).format(date)
}
