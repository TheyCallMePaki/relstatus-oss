import { describe, it, expect } from 'vitest'
import { timeTogether, ZERO_TOGETHER } from '../together'

const at = (s: string) => new Date(s)

describe('how long they have been together', () => {
  it('counts a whole year', () => {
    const t = timeTogether(at('2025-08-05T10:00:00'), at('2026-08-05T10:00:00'))
    expect(t).toMatchObject({ years: 1, months: 0, days: 0 })
  })

  it('counts months and days, not just days', () => {
    const t = timeTogether(at('2026-05-02T10:00:00'), at('2026-08-05T10:00:00'))
    expect(t).toMatchObject({ years: 0, months: 3, days: 3 })
  })

  it('borrows the real length of the previous month, not a flat 30', () => {
    // 31 January to 2 March: February is short, so this is 1 month and a day or two.
    const t = timeTogether(at('2026-01-31T10:00:00'), at('2026-03-02T10:00:00'))
    expect(t.months).toBe(1)
    expect(t.days).toBeGreaterThan(0)
  })

  it('runs the clock through the day', () => {
    const t = timeTogether(at('2026-08-05T10:00:00'), at('2026-08-05T13:45:20'))
    expect(t).toMatchObject({ hours: 3, minutes: 45, seconds: 20 })
  })

  it('counts elapsed time across midnight, not calendar days', () => {
    // 23:00 to 01:00 is two hours. The date changed; the time together did not
    // become a day.
    const t = timeTogether(at('2026-08-04T23:00:00'), at('2026-08-05T01:00:00'))
    expect(t.days).toBe(0)
    expect(t.hours).toBe(2)
  })

  it('gives a total in days for the short version', () => {
    expect(timeTogether(at('2026-07-06T10:00:00'), at('2026-08-05T10:00:00')).totalDays).toBe(30)
  })

  it('never counts backwards for a date in the future', () => {
    expect(timeTogether(at('2027-01-01T00:00:00'), at('2026-08-05T10:00:00'))).toEqual(
      ZERO_TOGETHER,
    )
  })

  it('is all zeros at the very instant they start', () => {
    const now = at('2026-08-05T10:00:00')
    expect(timeTogether(now, now)).toEqual(ZERO_TOGETHER)
  })

  it('counts a leap-day anniversary on the 28th in a common year', () => {
    // Same reasoning as an Esfand 30 birthday landing on the 29th: the humane
    // answer, not the arithmetic one.
    const t = timeTogether(at('2024-02-29T12:00:00'), at('2025-02-28T12:00:00'))
    expect(t).toMatchObject({ years: 1, months: 0, days: 0 })
  })
})
