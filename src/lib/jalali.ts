// Named imports, not a default: jalaali-js is CommonJS and the interop default
// is undefined under Vitest's ESM loader.
import { toJalaali, toGregorian, isLeapJalaaliYear, jalaaliMonthLength } from 'jalaali-js'

/**
 * Every Jalali calculation in this product lives here. Nothing else does
 * calendar maths — one place to be right, one place to be wrong.
 *
 * Dates are stored as UTC instants everywhere; Jalali is a rendering concern.
 * The one thing that must never drift is *which day* an instant falls on, and
 * that is always answered in Tehran time, never in the server's timezone.
 */

const TEHRAN_OFFSET_MINUTES = 3 * 60 + 30

/** Farvardin first. */
export const JALALI_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
]

/** Saturday first — the Iranian week, not the European one. */
export const WEEKDAYS_FA = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج']

export type JalaliDate = { jy: number; jm: number; jd: number }

/** The instant, shifted so its calendar fields read as Tehran wall-clock. */
function inTehran(date: Date): Date {
  return new Date(date.getTime() + TEHRAN_OFFSET_MINUTES * 60_000)
}

/** Which Jalali day an instant falls on, in Tehran. */
export function toJalali(date: Date): JalaliDate {
  const t = inTehran(date)
  return toJalaali(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())
}

/** Midnight Tehran on a Jalali day, as a UTC instant. */
export function fromJalali(jy: number, jm: number, jd: number): Date {
  const { gy, gm, gd } = toGregorian(jy, jm, jd)
  return new Date(Date.UTC(gy, gm - 1, gd) - TEHRAN_OFFSET_MINUTES * 60_000)
}

/**
 * Today as 'YYYY-MM-DD' Gregorian, by Tehran's clock.
 *
 * For the columns that store a *day* rather than an instant — a period start,
 * a birthday. At 00:30 in Tehran it is still yesterday in UTC, and a period
 * logged then belongs to the day she is actually living in.
 */
export function todayInTehran(now: Date = new Date()): string {
  return inTehran(now).toISOString().slice(0, 10)
}

export function isJalaliLeapYear(jy: number): boolean {
  return isLeapJalaaliYear(jy)
}

export function jalaliMonthLength(jy: number, jm: number): number {
  return jalaaliMonthLength(jy, jm)
}

/**
 * A month laid out as weeks of seven, Saturday first.
 *
 * Padding is `null`, never a day from the neighbouring month: a calendar that
 * shows the 31st of last month in grey invites someone to tap it, and then it
 * has to decide what that means.
 */
export function monthGrid(jy: number, jm: number): (Date | null)[][] {
  const length = jalaliMonthLength(jy, jm)
  const first = fromJalali(jy, jm, 1)

  // getUTCDay() on the Tehran-shifted instant: 0 is Sunday, and Saturday (6)
  // is our first column.
  const sunday = inTehran(first).getUTCDay()
  const lead = (sunday + 1) % 7

  const cells: (Date | null)[] = Array(lead).fill(null)
  for (let jd = 1; jd <= length; jd++) cells.push(fromJalali(jy, jm, jd))
  while (cells.length % 7 !== 0) cells.push(null)

  const weeks: (Date | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}

/** The half-open UTC range covering a Jalali month — for `WHERE at >= x AND at < y`. */
export function jalaliMonthRange(jy: number, jm: number): { start: Date; end: Date } {
  const start = fromJalali(jy, jm, 1)
  const end =
    jm === 12 ? fromJalali(jy + 1, 1, 1) : fromJalali(jy, jm + 1, 1)
  return { start, end }
}
