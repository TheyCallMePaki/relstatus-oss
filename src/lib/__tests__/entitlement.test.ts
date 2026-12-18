import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest'
import { createTestDb } from '@/db/__tests__/testDb'
import { users } from '@/db/schema'
import { createPanel, createInvite, acceptInvite, cutPanel } from '@/lib/panel-service'
import { grantSubscription } from '@/lib/billing-service'
import { getPanelAccess, FREE_DATE_IDEAS } from '@/lib/entitlement'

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
  process.env.PAY_CARD_TO_CARD = 'true'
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
afterEach(() => {
  delete process.env.PAY_CARD_TO_CARD
})

async function couple() {
  const panel = await createPanel(ctx.db, sara, 'female')
  const invite = await createInvite(ctx.db, panel.id, sara)
  if ('error' in invite) throw new Error(invite.error)
  await acceptInvite(ctx.db, invite.token, ali, 'male')
  return panel.id
}

describe('a stranger', () => {
  it('gets nothing at all, not even a shape', async () => {
    expect(await getPanelAccess(ctx.db, await couple(), reza)).toBeNull()
  })
})

describe('without a subscription', () => {
  it('keeps the free sections live', async () => {
    const access = await getPanelAccess(ctx.db, await couple(), sara)
    expect(access?.entitled).toBe(false)
    expect(access?.sections.avatars).toBe('live')
    expect(access?.sections.birthdays).toBe('live')
    expect(access?.sections.calendar).toBe('live')
  })

  it('blurs the journal and the photos, and greys the cycle entirely', async () => {
    const access = await getPanelAccess(ctx.db, await couple(), sara)
    expect(access?.sections.journal).toBe('blurred')
    expect(access?.sections.photos).toBe('blurred')
    expect(access?.sections.cycle).toBe('grey')
  })

  it('shows a taste of the date ideas and no more', async () => {
    const access = await getPanelAccess(ctx.db, await couple(), sara)
    expect(access?.sections.dateIdeas).toBe('live')
    expect(access?.dateIdeaLimit).toBe(FREE_DATE_IDEAS)
  })

  it('refuses every write, including to the calendar', async () => {
    const access = await getPanelAccess(ctx.db, await couple(), sara)
    expect(access?.canWrite).toBe(false)
  })
})

describe('with a subscription', () => {
  it('opens everything', async () => {
    const panelId = await couple()
    await grantSubscription(ctx.db, sara, 1, 'paid')

    const access = await getPanelAccess(ctx.db, panelId, sara)
    expect(access?.entitled).toBe(true)
    expect(Object.values(access!.sections).every((s) => s === 'live')).toBe(true)
    expect(access?.dateIdeaLimit).toBeNull()
    expect(access?.canWrite).toBe(true)
  })

  it('still refuses writes to an archived panel', async () => {
    const panelId = await couple()
    await grantSubscription(ctx.db, sara, 1, 'paid')
    await cutPanel(ctx.db, panelId, sara)

    const access = await getPanelAccess(ctx.db, panelId, sara)
    expect(access?.sections.journal).toBe('live')
    expect(access?.canWrite).toBe(false)
  })
})

describe('before any payment method is live', () => {
  it('treats everyone as entitled, because nobody can buy anything', async () => {
    delete process.env.PAY_CARD_TO_CARD
    const access = await getPanelAccess(ctx.db, await couple(), sara)
    expect(access?.entitled).toBe(true)
    expect(access?.sections.cycle).toBe('live')
    expect(access?.dateIdeaLimit).toBeNull()
  })
})
