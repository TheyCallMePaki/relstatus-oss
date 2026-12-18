/**
 * How long they have been together, broken into the parts a person actually
 * says out loud: years, months, days, then the clock.
 *
 * Months are counted by walking the calendar rather than dividing by 30, because
 * "two months and three days" has to still be true on the day it is read. This
 * is the emotional centre of the panel screen — it being subtly wrong is worse
 * than it being absent.
 */
export type Together = {
  years: number
  months: number
  days: number
  hours: number
  minutes: number
  seconds: number
  /** Total days, for the one-line version. */
  totalDays: number
}

export const ZERO_TOGETHER: Together = {
  years: 0,
  months: 0,
  days: 0,
  hours: 0,
  minutes: 0,
  seconds: 0,
  totalDays: 0,
}

export function timeTogether(from: Date, now: Date): Together {
  // The future, or this instant, is zero — never a negative counter.
  if (now <= from) return { ...ZERO_TOGETHER }

  let years = now.getFullYear() - from.getFullYear()
  let months = now.getMonth() - from.getMonth()
  if (months < 0) {
    months += 12
    years--
  }

  // Walk forward from the start date by whole months and see where we land.
  // Subtracting month numbers directly gets 31 January to 2 March wrong no
  // matter how the borrow is written.
  let anchor = addMonths(from, years * 12 + months)
  if (anchor > now) {
    months--
    if (months < 0) {
      months += 12
      years--
    }
    anchor = addMonths(from, years * 12 + months)
  }
  const days = Math.floor((now.getTime() - anchor.getTime()) / 86_400_000)

  // The clock part is the remainder of the current day.
  let rest: number
  const sameClock = new Date(now)
  sameClock.setHours(from.getHours(), from.getMinutes(), from.getSeconds(), from.getMilliseconds())
  if (sameClock > now) sameClock.setDate(sameClock.getDate() - 1)

  rest = now.getTime() - sameClock.getTime()
  const hours = Math.floor(rest / 3_600_000)
  const minutes = Math.floor((rest % 3_600_000) / 60_000)
  const seconds = Math.floor((rest % 60_000) / 1000)

  const totalDays = Math.floor((now.getTime() - from.getTime()) / 86_400_000)

  return { years, months, days, hours, minutes, seconds, totalDays }
}

/**
 * Adding months clamps rather than overflowing: 31 January plus one month is
 * 28 February, not 3 March. Same reasoning as an Esfand 30 birthday landing on
 * the 29th — the humane answer, not the arithmetic one.
 */
function addMonths(date: Date, count: number): Date {
  const out = new Date(date)
  const targetDay = date.getDate()
  out.setDate(1)
  out.setMonth(out.getMonth() + count)
  const lastDay = new Date(out.getFullYear(), out.getMonth() + 1, 0).getDate()
  out.setDate(Math.min(targetDay, lastDay))
  return out
}
