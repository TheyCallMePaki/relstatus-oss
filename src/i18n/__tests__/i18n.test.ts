import { describe, it, expect } from 'vitest'
import { getDictionary, dirFor, resolveLocale, interpolate } from '@/i18n'
import { fa } from '@/i18n/fa'
import { en } from '@/i18n/en'

type Tree = Record<string, unknown>

function keyPaths(obj: Tree, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null
      ? keyPaths(v as Tree, `${prefix}${k}.`)
      : [`${prefix}${k}`],
  )
}

function allValues(obj: Tree): string[] {
  return Object.values(obj).flatMap((v) =>
    typeof v === 'object' && v !== null ? allValues(v as Tree) : [String(v)],
  )
}

describe('dictionaries', () => {
  it('en has exactly the same keys as fa', () => {
    expect(keyPaths(en as unknown as Tree).sort()).toEqual(keyPaths(fa as unknown as Tree).sort())
  })

  it('has no empty strings', () => {
    for (const dict of [fa, en]) {
      for (const value of allValues(dict as unknown as Tree)) {
        expect(value.trim().length).toBeGreaterThan(0)
      }
    }
  })

  it('uses Latin digits everywhere, in both languages', () => {
    for (const dict of [fa, en]) {
      for (const value of allValues(dict as unknown as Tree)) {
        expect(value).not.toMatch(/[۰-۹٠-٩]/)
      }
    }
  })

  it('has the billing copy the subscription screen needs', () => {
    for (const dict of [fa, en]) {
      expect(Object.keys(dict.billing).length).toBeGreaterThan(0)
      expect(dict.billing.title.length).toBeGreaterThan(0)
      expect(dict.billing.activeUntil).toContain('{date}')
      expect(dict.billing.price).toContain('{toman}')
      expect(dict.billing.signalMemories).toContain('{name}')
      expect(dict.billing.signalMemories).toContain('{count}')
      expect(dict.billing.errors.not_yours.length).toBeGreaterThan(0)
    }
  })

  it('speaks khodemooni Persian, not formal Persian', () => {
    const all = JSON.stringify(fa)
    expect(all).not.toContain('خوش آمدید')
    expect(all).not.toContain('نام شما')
    expect(fa.auth.welcome).toContain('خوش اومدی')
  })
})

describe('getDictionary', () => {
  it('returns Persian for fa', () => {
    expect(getDictionary('fa')).toBe(fa)
  })

  it('returns English for en', () => {
    expect(getDictionary('en')).toBe(en)
  })
})

describe('dirFor', () => {
  it('is rtl for Persian and ltr for English', () => {
    expect(dirFor('fa')).toBe('rtl')
    expect(dirFor('en')).toBe('ltr')
  })
})

describe('resolveLocale', () => {
  it.each([['fa', 'fa'], ['en', 'en'], ['de', 'fa'], [undefined, 'fa'], [null, 'fa']])(
    'resolves %s to %s',
    (input, expected) => {
      expect(resolveLocale(input as string | undefined | null)).toBe(expected)
    },
  )
})

describe('interpolate', () => {
  it('substitutes named values', () => {
    expect(interpolate('سلام {name} جان', { name: 'سارا' })).toBe('سلام سارا جان')
  })

  it('leaves unknown placeholders alone', () => {
    expect(interpolate('Hey {missing}', {})).toBe('Hey {missing}')
  })
})
