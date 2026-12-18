import { describe, it, expect } from 'vitest'
import { formatToman, formatDate } from '@/lib/format'

describe('formatToman', () => {
  it('groups thousands with Latin digits', () => {
    expect(formatToman(100_000)).toBe('100,000')
    expect(formatToman(250_000)).toBe('250,000')
  })

  it('never emits Persian digits', () => {
    expect(formatToman(1_234_567)).toMatch(/^[0-9,]+$/)
  })
})

describe('formatDate', () => {
  const d = new Date('2026-08-05T09:00:00Z')

  it('uses the Jalali calendar for Persian, with Latin digits', () => {
    const out = formatDate(d, 'fa')
    expect(out).toContain('1405')
    expect(out).toContain('مرداد')
    expect(out).not.toMatch(/[۰-۹]/)
  })

  it('uses the Gregorian calendar for English', () => {
    expect(formatDate(d, 'en')).toBe('5 August 2026')
  })
})
