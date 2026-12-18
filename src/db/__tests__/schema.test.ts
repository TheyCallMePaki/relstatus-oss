import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import { eq } from 'drizzle-orm'
import { createTestDb } from './testDb'
import { users, panels, panelMembers, payments } from '@/db/schema'

let ctx: Awaited<ReturnType<typeof createTestDb>>

beforeAll(async () => {
  ctx = await createTestDb()
})
afterAll(async () => {
  await ctx.close()
})
beforeEach(async () => {
  await ctx.reset()
})

describe('schema', () => {
  it('stores a user with a canonical phone', async () => {
    const [u] = await ctx.db
      .insert(users)
      .values({ phone: '+989121234567', nickname: 'سارا', gender: 'female' })
      .returning()
    expect(u.id).toBeTruthy()
    expect(u.phone).toBe('+989121234567')
  })

  it('defaults locale to fa and theme to auto', async () => {
    const [u] = await ctx.db.insert(users).values({ phone: '+989121234567' }).returning()
    expect(u.locale).toBe('fa')
    expect(u.theme).toBe('auto')
  })

  it('rejects a duplicate phone', async () => {
    await ctx.db.insert(users).values({ phone: '+989121234567' })
    await expect(ctx.db.insert(users).values({ phone: '+989121234567' })).rejects.toThrow()
  })

  it('defaults a new panel to active', async () => {
    const [p] = await ctx.db.insert(panels).values({ name: 'ما' }).returning()
    expect(p.status).toBe('active')
  })

  it('links two members to one panel', async () => {
    const [sara] = await ctx.db
      .insert(users)
      .values({ phone: '+989121111111', gender: 'female' })
      .returning()
    const [ali] = await ctx.db
      .insert(users)
      .values({ phone: '+989122222222', gender: 'male' })
      .returning()
    const [p] = await ctx.db.insert(panels).values({}).returning()
    await ctx.db.insert(panelMembers).values([
      { panelId: p.id, userId: sara.id, role: 'a', gender: 'female' },
      { panelId: p.id, userId: ali.id, role: 'b', gender: 'male' },
    ])
    const members = await ctx.db
      .select()
      .from(panelMembers)
      .where(eq(panelMembers.panelId, p.id))
    expect(members).toHaveLength(2)
  })

  it('cascades member rows when a panel is deleted', async () => {
    const [u] = await ctx.db
      .insert(users)
      .values({ phone: '+989123333333', gender: 'female' })
      .returning()
    const [p] = await ctx.db.insert(panels).values({}).returning()
    await ctx.db
      .insert(panelMembers)
      .values({ panelId: p.id, userId: u.id, role: 'a', gender: 'female' })
    await ctx.db.delete(panels).where(eq(panels.id, p.id))
    const members = await ctx.db.select().from(panelMembers)
    expect(members).toHaveLength(0)
  })
})

describe('payments', () => {
  async function aUser() {
    const [u] = await ctx.db.insert(users).values({ phone: '+989121234567' }).returning()
    return u.id as string
  }

  it('defaults a new payment to pending', async () => {
    const [p] = await ctx.db
      .insert(payments)
      .values({ userId: await aUser(), plan: '1mo', amountToman: 100_000, method: 'card_to_card' })
      .returning()
    expect(p.status).toBe('pending')
    expect(p.method).toBe('card_to_card')
    expect(p.reviewedAt).toBeNull()
  })

  it('stores a rejection with who decided it and why', async () => {
    const userId = await aUser()
    const [p] = await ctx.db
      .insert(payments)
      .values({ userId, plan: '1mo', amountToman: 100_000, method: 'card_to_card' })
      .returning()

    const [updated] = await ctx.db
      .update(payments)
      .set({
        status: 'rejected',
        reviewedByUserId: userId,
        reviewedAt: new Date(),
        rejectionReason: 'مبلغ نمی‌خونه',
      })
      .where(eq(payments.id, p.id))
      .returning()

    expect(updated.status).toBe('rejected')
    expect(updated.rejectionReason).toBe('مبلغ نمی‌خونه')
  })

  it('refuses to let two payments claim the same transfer reference', async () => {
    const userId = await aUser()
    const row = { userId, plan: '1mo', amountToman: 100_000, method: 'card_to_card' as const }
    await ctx.db.insert(payments).values({ ...row, proofReference: '123456789012' })
    await expect(
      ctx.db.insert(payments).values({ ...row, proofReference: '123456789012' }),
    ).rejects.toThrow()
  })

  it('lets many payments have no reference at all', async () => {
    const userId = await aUser()
    const row = { userId, plan: '1mo', amountToman: 100_000, method: 'card_to_card' as const }
    await ctx.db.insert(payments).values(row)
    await expect(ctx.db.insert(payments).values(row)).resolves.not.toThrow()
  })
})
