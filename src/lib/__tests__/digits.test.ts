import { describe, it, expect } from 'vitest'
import { toPersianDigits, toLatinDigits } from '@/lib/digits'

describe('toPersianDigits', () => {
  it('converts every Latin digit', () => {
    expect(toPersianDigits('0123456789')).toBe('۰۱۲۳۴۵۶۷۸۹')
  })

  it('accepts numbers', () => {
    expect(toPersianDigits(100000)).toBe('۱۰۰۰۰۰')
  })

  it('leaves non-digits untouched', () => {
    expect(toPersianDigits('۲۴۷ روز')).toBe('۲۴۷ روز')
    expect(toPersianDigits('09121234567')).toBe('۰۹۱۲۱۲۳۴۵۶۷')
  })
})

describe('toLatinDigits', () => {
  it('converts Persian digits back', () => {
    expect(toLatinDigits('۰۹۱۲۱۲۳۴۵۶۷')).toBe('09121234567')
  })

  it('converts Arabic-Indic digits too', () => {
    expect(toLatinDigits('٠١٢٣٤٥٦٧٨٩')).toBe('0123456789')
  })
})
