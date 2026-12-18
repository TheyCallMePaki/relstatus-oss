import { describe, it, expect } from 'vitest'
import { resolveTheme, resolveThemePreference } from '@/lib/theme'

describe('resolveTheme with auto', () => {
  it.each([6, 9, 12, 15, 17])('is light at %i:00', (hour) => {
    expect(resolveTheme('auto', hour)).toBe('light')
  })

  it.each([18, 21, 0, 3, 5])('is dark at %i:00', (hour) => {
    expect(resolveTheme('auto', hour)).toBe('dark')
  })

  it('flips exactly at the boundaries', () => {
    expect(resolveTheme('auto', 5)).toBe('dark')
    expect(resolveTheme('auto', 6)).toBe('light')
    expect(resolveTheme('auto', 17)).toBe('light')
    expect(resolveTheme('auto', 18)).toBe('dark')
  })
})

describe('resolveTheme when pinned', () => {
  it('stays light all night', () => {
    expect(resolveTheme('light', 2)).toBe('light')
    expect(resolveTheme('light', 14)).toBe('light')
  })

  it('stays dark all day', () => {
    expect(resolveTheme('dark', 2)).toBe('dark')
    expect(resolveTheme('dark', 14)).toBe('dark')
  })
})

describe('resolveThemePreference', () => {
  it.each([
    ['auto', 'auto'],
    ['light', 'light'],
    ['dark', 'dark'],
    ['neon', 'auto'],
    [undefined, 'auto'],
    [null, 'auto'],
  ])('resolves %s to %s', (input, expected) => {
    expect(resolveThemePreference(input as string | undefined | null)).toBe(expected)
  })
})
