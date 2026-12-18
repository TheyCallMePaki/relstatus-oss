import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest'
import { createTestDb } from '@/db/__tests__/testDb'
import { users } from '@/db/schema'
import {
  PLANS,
  getEntitlement,
  grantSubscription,
  extendForHold,
  issueToken,
  redeemToken,
  generateTokenCode,
} from '@/lib/billing-service'

let ctx: Awaited<ReturnType<typeof createTestDb>>
let sara: string
let ali: string

const DAY = 24 * 60 * 60 * 1000

beforeAll(async () => {
  ctx = await createTestDb()
})
afterAll(async () => {
  await ctx.close()
})
beforeEach(async () => {
  vi.useRealTimers()
  await ctx.reset()
  const rows = await ctx.db
    .insert(users)
    .values([
      { phone: '+989121111111', nickname: 'سارا', gender: 'female' },
      { phone: '+989122222222', nickname: 'علی', gender: 'male' },
    ])
    .returning()
  sara = rows[0].id
  ali = rows[1].id
})

function daysFromNow(d: Date) {
  return Math.round((d.getTime() - Date.now()) / DAY)
}

describe('PLANS', () => {
  it('prices in whole toman, per person', () => {
    expect(PLANS['1mo']).toEqual({ months: 1, toman: 100_000 })
    expect(PLANS['3mo']).toEqual({ months: 3, toman: 250_000 })
  })

  it('makes 3 months cheaper per month than 1', () => {
    expect(PLANS['3mo'].toman / 3).toBeLessThan(PLANS['1mo'].toman)
  })
})

describe('getEntitlement', () => {
  it('is inactive with no subscription', async () => {
    expect(await getEntitlement(ctx.db, sara)).toEqual({ active: false, expiresAt: null })
  })

  it('is active after a grant', async () => {
    await grantSubscription(ctx.db, sara, 1, 'paid')
    const e = await getEntitlement(ctx.db, sara)
    expect(e.active).toBe(true)
    expect(daysFromNow(e.expiresAt!)).toBe(30)
  })

  it('does not leak between users', async () => {
    await grantSubscription(ctx.db, sara, 1, 'paid')
    expect((await getEntitlement(ctx.db, ali)).active).toBe(false)
  })
})

describe('grantSubscription', () => {
  it('stacks instead of overwriting', async () => {
    await grantSubscription(ctx.db, sara, 1, 'paid')
    const second = await grantSubscription(ctx.db, sara, 1, 'paid')
    expect(daysFromNow(second.expiresAt)).toBe(60)
  })

  it('starts from now once the old one has expired', async () => {
    await grantSubscription(ctx.db, sara, 1, 'paid')
    vi.useFakeTimers()
    vi.setSystemTime(new Date(Date.now() + 40 * DAY))
    const next = await grantSubscription(ctx.db, sara, 1, 'paid')
    expect(daysFromNow(next.expiresAt)).toBe(30)
  })
})

describe('extendForHold', () => {
  it('pushes expiry out by the days held', async () => {
    await grantSubscription(ctx.db, sara, 1, 'paid')
    await extendForHold(ctx.db, sara, 3)
    expect(daysFromNow((await getEntitlement(ctx.db, sara)).expiresAt!)).toBe(33)
  })

  it('does nothing for a user with no subscription', async () => {
    await extendForHold(ctx.db, sara, 3)
    expect((await getEntitlement(ctx.db, sara)).active).toBe(false)
  })

  it('ignores zero days', async () => {
    await grantSubscription(ctx.db, sara, 1, 'paid')
    await extendForHold(ctx.db, sara, 0)
    expect(daysFromNow((await getEntitlement(ctx.db, sara)).expiresAt!)).toBe(30)
  })
})

describe('generateTokenCode', () => {
  it('avoids characters people misread', () => {
    for (let i = 0; i < 200; i++) {
      expect(generateTokenCode()).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{10}$/)
    }
  })
})

describe('redeemToken', () => {
  it('grants the months and marks the token used', async () => {
    const { code } = await issueToken(ctx.db, sara, 1, 'prize_bucket')
    expect(await redeemToken(ctx.db, sara, code)).toEqual({ ok: true, months: 1 })
    expect((await getEntitlement(ctx.db, sara)).active).toBe(true)
  })

  it('accepts lowercase and stray spaces', async () => {
    const { code } = await issueToken(ctx.db, sara, 1, 'prize_bucket')
    expect(await redeemToken(ctx.db, sara, `  ${code.toLowerCase()} `)).toEqual({
      ok: true,
      months: 1,
    })
  })

  it('cannot be used twice', async () => {
    const { code } = await issueToken(ctx.db, sara, 1, 'prize_bucket')
    await redeemToken(ctx.db, sara, code)
    expect(await redeemToken(ctx.db, sara, code)).toEqual({ ok: false, error: 'already_used' })
  })

  it('refuses someone the token was not issued to', async () => {
    const { code } = await issueToken(ctx.db, sara, 1, 'prize_bucket')
    expect(await redeemToken(ctx.db, ali, code)).toEqual({ ok: false, error: 'not_yours' })
  })

  it('refuses an unknown code', async () => {
    expect(await redeemToken(ctx.db, sara, 'NOPENOPE22')).toEqual({
      ok: false,
      error: 'invalid',
    })
  })

  it('refuses a token past 90 days', async () => {
    const { code } = await issueToken(ctx.db, sara, 1, 'prize_bucket')
    vi.useFakeTimers()
    vi.setSystemTime(new Date(Date.now() + 91 * DAY))
    expect(await redeemToken(ctx.db, sara, code)).toEqual({ ok: false, error: 'expired' })
  })
})
