import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest'
import { eq } from 'drizzle-orm'
import { createTestDb } from '@/db/__tests__/testDb'
import { otpRequests } from '@/db/schema'
import { generateCode, hashCode, issueOtp, verifyOtp, RateLimitError } from '@/lib/otp'

let ctx: Awaited<ReturnType<typeof createTestDb>>
const PHONE = '+989121234567'

beforeAll(async () => {
  ctx = await createTestDb()
})
afterAll(async () => {
  await ctx.close()
})
beforeEach(async () => {
  process.env.OTP_PEPPER = 'test-pepper-value'
  vi.useRealTimers()
  await ctx.reset()
})

describe('generateCode', () => {
  it('returns exactly 6 Latin digits', () => {
    for (let i = 0; i < 50; i++) expect(generateCode()).toMatch(/^\d{6}$/)
  })
})

describe('hashCode', () => {
  it('is deterministic and does not leak the code', () => {
    const h = hashCode('123456')
    expect(h).toBe(hashCode('123456'))
    expect(h).not.toContain('123456')
  })
})

describe('issueOtp', () => {
  it('stores only the hash, never the code', async () => {
    const { code } = await issueOtp(ctx.db, PHONE)
    const [row] = await ctx.db.select().from(otpRequests).where(eq(otpRequests.phone, PHONE))
    expect(row.codeHash).toBe(hashCode(code))
    expect(JSON.stringify(row)).not.toContain(code)
  })

  it('throws RateLimitError on the fourth request', async () => {
    await issueOtp(ctx.db, PHONE)
    await issueOtp(ctx.db, PHONE)
    await issueOtp(ctx.db, PHONE)
    await expect(issueOtp(ctx.db, PHONE)).rejects.toBeInstanceOf(RateLimitError)
  })
})

describe('verifyOtp', () => {
  it('accepts the right code', async () => {
    const { code } = await issueOtp(ctx.db, PHONE)
    expect(await verifyOtp(ctx.db, PHONE, code)).toBe('ok')
  })

  it('rejects the wrong code', async () => {
    await issueOtp(ctx.db, PHONE)
    expect(await verifyOtp(ctx.db, PHONE, '000000')).toBe('invalid')
  })

  it('cannot reuse a consumed code', async () => {
    const { code } = await issueOtp(ctx.db, PHONE)
    expect(await verifyOtp(ctx.db, PHONE, code)).toBe('ok')
    expect(await verifyOtp(ctx.db, PHONE, code)).toBe('expired')
  })

  it('rejects after 5 wrong attempts', async () => {
    const { code } = await issueOtp(ctx.db, PHONE)
    for (let i = 0; i < 5; i++) await verifyOtp(ctx.db, PHONE, '000000')
    expect(await verifyOtp(ctx.db, PHONE, code)).toBe('too_many_attempts')
  })

  it('rejects an expired code', async () => {
    const { code } = await issueOtp(ctx.db, PHONE)
    vi.useFakeTimers()
    vi.setSystemTime(new Date(Date.now() + 6 * 60 * 1000))
    expect(await verifyOtp(ctx.db, PHONE, code)).toBe('expired')
  })
})
