import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import { createTestDb } from '@/db/__tests__/testDb'
import { users } from '@/db/schema'
import {
  createPanel,
  createInvite,
  acceptInvite,
  requestHold,
  cutPanel,
} from '@/lib/panel-service'
import { grantSubscription } from '@/lib/billing-service'
import { canAccessPanel, canWrite } from '@/lib/access'

let ctx: Awaited<ReturnType<typeof createTestDb>>
let sara: string
let ali: string
let reza: string

beforeAll(async () => {
  ctx = await createTestDb()
})
afterAll(async () => {
  await ctx.close()
  delete process.env.PAY_CARD_TO_CARD
})
beforeEach(async () => {
  delete process.env.PAY_CARD_TO_CARD
  await ctx.reset()
  const rows = await ctx.db
    .insert(users)
    .values([
      { phone: '+989121111111', nickname: 'سارا', gender: 'female' },
      { phone: '+989122222222', nickname: 'علی', gender: 'male' },
      { phone: '+989123333333', nickname: 'رضا', gender: 'male' },
    ])
    .returning()
  sara = rows[0].id
  ali = rows[1].id
  reza = rows[2].id
})

async function couple() {
  const panel = await createPanel(ctx.db, sara, 'female')
  const invite = await createInvite(ctx.db, panel.id, sara)
  if ('error' in invite) throw new Error(invite.error)
  await acceptInvite(ctx.db, invite.token, ali, 'male')
  return panel.id
}

describe('membership', () => {
  it('refuses a stranger', async () => {
    const panelId = await couple()
    expect(await canAccessPanel(ctx.db, panelId, reza)).toEqual({
      allowed: false,
      reason: 'not_member',
    })
  })

  it('allows a member', async () => {
    const panelId = await couple()
    expect(await canAccessPanel(ctx.db, panelId, sara)).toEqual({ allowed: true })
  })
})

describe('panel state', () => {
  it('keeps an on-hold panel readable but not writable', async () => {
    const panelId = await couple()
    await requestHold(ctx.db, panelId, sara)
    await requestHold(ctx.db, panelId, ali)

    expect(await canAccessPanel(ctx.db, panelId, sara)).toEqual({ allowed: true })
    expect(await canWrite(ctx.db, panelId, sara)).toEqual({ allowed: false, reason: 'on_hold' })
  })

  it('keeps an archived panel readable but not writable', async () => {
    const panelId = await couple()
    await cutPanel(ctx.db, panelId, sara)

    expect(await canAccessPanel(ctx.db, panelId, sara)).toEqual({ allowed: true })
    expect(await canWrite(ctx.db, panelId, sara)).toEqual({ allowed: false, reason: 'archived' })
  })
})

describe('subscription gating', () => {
  it('still lets a lapsed partner open the panel — the wall is gone', async () => {
    process.env.PAY_CARD_TO_CARD = 'true'
    const panelId = await couple()
    await grantSubscription(ctx.db, sara, 1, 'paid')

    expect(await canAccessPanel(ctx.db, panelId, ali)).toEqual({ allowed: true })
  })

  it('refuses a lapsed partner every write', async () => {
    process.env.PAY_CARD_TO_CARD = 'true'
    const panelId = await couple()
    await grantSubscription(ctx.db, sara, 1, 'paid')

    expect(await canWrite(ctx.db, panelId, sara)).toEqual({ allowed: true })
    expect(await canWrite(ctx.db, panelId, ali)).toEqual({
      allowed: false,
      reason: 'no_subscription',
    })
  })

  it('lets everyone write while no payment method is live', async () => {
    const panelId = await couple()
    expect(await canWrite(ctx.db, panelId, sara)).toEqual({ allowed: true })
    expect(await canWrite(ctx.db, panelId, ali)).toEqual({ allowed: true })
  })

  it('still refuses strangers', async () => {
    const panelId = await couple()
    expect(await canAccessPanel(ctx.db, panelId, reza)).toEqual({
      allowed: false,
      reason: 'not_member',
    })
  })
})
