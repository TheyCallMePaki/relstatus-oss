import { describe, it, expect } from 'vitest'
import {
  toJalali,
  fromJalali,
  jalaliMonthLength,
  monthGrid,
  isJalaliLeapYear,
  JALALI_MONTHS,
  WEEKDAYS_FA,
  todayInTehran,
} from '../jalali'

describe('converting', () => {
  it('puts Nowruz 1405 on the right day', () => {
    expect(toJalali(new Date('2026-03-21T09:00:00Z'))).toEqual({ jy: 1405, jm: 1, jd: 1 })
  })

  it('goes back the other way', () => {
    const d = fromJalali(1405, 1, 1)
    expect(toJalali(d)).toEqual({ jy: 1405, jm: 1, jd: 1 })
  })

  it('reads a date by Tehran time, not by the server clock', () => {
    // 22:00 UTC is already the next day in Tehran (+03:30).
    const late = new Date('2026-03-20T22:00:00Z')
    expect(toJalali(late)).toEqual({ jy: 1405, jm: 1, jd: 1 })
  })

  it('round-trips every day of a leap year without drifting', () => {
    const jy = 1403 // leap
    for (let jm = 1; jm <= 12; jm++) {
      for (let jd = 1; jd <= jalaliMonthLength(jy, jm); jd++) {
        expect(toJalali(fromJalali(jy, jm, jd))).toEqual({ jy, jm, jd })
      }
    }
  })
})

describe('month lengths', () => {
  it('gives the first six months 31 days', () => {
    for (let jm = 1; jm <= 6; jm++) expect(jalaliMonthLength(1404, jm)).toBe(31)
  })

  it('gives months seven to eleven 30 days', () => {
    for (let jm = 7; jm <= 11; jm++) expect(jalaliMonthLength(1404, jm)).toBe(30)
  })

  it('gives Esfand 30 days in a leap year and 29 otherwise', () => {
    expect(isJalaliLeapYear(1403)).toBe(true)
    expect(jalaliMonthLength(1403, 12)).toBe(30)
    expect(jalaliMonthLength(1404, 12)).toBe(29)
  })
})

describe('the month grid', () => {
  it('starts the week on Saturday, because Iran does', () => {
    expect(WEEKDAYS_FA[0]).toBe('ش')
  })

  it('covers exactly the days in the month', () => {
    const days = monthGrid(1404, 1)
      .flat()
      .filter((d): d is Date => d !== null)
    expect(days).toHaveLength(31)
  })

  it('pads with nulls, never with days from another month', () => {
    for (const day of monthGrid(1404, 7).flat()) {
      if (day) expect(toJalali(day).jm).toBe(7)
    }
  })

  it('lays every row out as a full week', () => {
    for (const week of monthGrid(1404, 9)) expect(week).toHaveLength(7)
  })

  it('puts the first day of the month in its real weekday column', () => {
    const grid = monthGrid(1405, 1)
    const first = grid[0].findIndex((d) => d !== null)
    // 1405-01-01 is 2026-03-21, a Saturday — the first column.
    expect(first).toBe(0)
  })

  it('names all twelve months', () => {
    expect(JALALI_MONTHS).toHaveLength(12)
    expect(JALALI_MONTHS[0]).toBe('فروردین')
    expect(JALALI_MONTHS[11]).toBe('اسفند')
  })
})

describe('todayInTehran', () => {
  it('answers with the Gregorian day it is in Tehran', () => {
    expect(todayInTehran(new Date('2026-08-06T09:00:00Z'))).toBe('2026-08-06')
  })

  it('has already turned over when Tehran is past midnight and UTC is not', () => {
    // 21:00 UTC is 00:30 the next day in Tehran. A period logged then belongs
    // to the day she is actually living in.
    expect(todayInTehran(new Date('2026-08-06T21:00:00Z'))).toBe('2026-08-07')
  })

  it('has not turned over yet while Tehran is still on the old day', () => {
    expect(todayInTehran(new Date('2026-08-06T20:00:00Z'))).toBe('2026-08-06')
  })
})
