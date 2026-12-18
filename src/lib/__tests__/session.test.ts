import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest'
import { createTestDb } from '@/db/__tests__/testDb'
import { users, sessions } from '@/db/schema'
import { createSession, getSessionUser, destroySession } from '@/lib/session'

let ctx: Awaited<ReturnType<typeof createTestDb>>
let userId: string

beforeAll(async () => {
  ctx = await createTestDb()
})
afterAll(async () => {
  await ctx.close()
})
beforeEach(async () => {
  process.env.SESSION_SECRET = 'test-session-secret'
  vi.useRealTimers()
  await ctx.reset()
  const [u] = await ctx.db
    .insert(users)
    .values({ phone: '+989121234567', nickname: 'سارا', gender: 'female' })
    .returning()
  userId = u.id
})

describe('sessions', () => {
  it('returns a token that resolves to the user', async () => {
    const token = await createSession(ctx.db, userId)
    const user = await getSessionUser(ctx.db, token)
    expect(user?.id).toBe(userId)
    expect(user?.nickname).toBe('سارا')
    expect(user?.locale).toBe('fa')
    expect(user?.theme).toBe('auto')
  })

  it('stores the hash, never the raw token', async () => {
    const token = await createSession(ctx.db, userId)
    const [row] = await ctx.db.select().from(sessions)
    expect(row.tokenHash).not.toBe(token)
    expect(JSON.stringify(row)).not.toContain(token)
  })

  it('returns null for an unknown token', async () => {
    expect(await getSessionUser(ctx.db, 'nonsense')).toBeNull()
  })

  it('returns null after destroy', async () => {
    const token = await createSession(ctx.db, userId)
    await destroySession(ctx.db, token)
    expect(await getSessionUser(ctx.db, token)).toBeNull()
  })

  it('returns null once expired', async () => {
    const token = await createSession(ctx.db, userId)
    vi.useFakeTimers()
    vi.setSystemTime(new Date(Date.now() + 31 * 24 * 60 * 60 * 1000))
    expect(await getSessionUser(ctx.db, token)).toBeNull()
  })
})
