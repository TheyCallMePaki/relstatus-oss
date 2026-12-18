import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest'
import { eq } from 'drizzle-orm'
import { createTestDb } from '@/db/__tests__/testDb'
import { users, panels } from '@/db/schema'
import {
  createPanel,
  createInvite,
  acceptInvite,
  requestHold,
  resumePanel,
  expireHolds,
} from '@/lib/panel-service'

let ctx: Awaited<ReturnType<typeof createTestDb>>
let sara: string
let ali: string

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

async function couple() {
  const panel = await createPanel(ctx.db, sara, 'female')
  const invite = await createInvite(ctx.db, panel.id, sara)
  if ('error' in invite) throw new Error(invite.error)
  await acceptInvite(ctx.db, invite.token, ali, 'male')
  return panel.id
}

async function statusOf(panelId: string) {
  const [p] = await ctx.db.select().from(panels).where(eq(panels.id, panelId))
  return p.status
}

describe('requestHold', () => {
  it('waits for the second partner before holding', async () => {
    const panelId = await couple()
    expect(await requestHold(ctx.db, panelId, sara)).toEqual({ ok: true, status: 'waiting' })
    expect(await statusOf(panelId)).toBe('active')
  })

  it('goes complicated once both have asked', async () => {
    const panelId = await couple()
    await requestHold(ctx.db, panelId, sara)
    expect(await requestHold(ctx.db, panelId, ali)).toEqual({
      ok: true,
      status: 'complicated',
    })
    expect(await statusOf(panelId)).toBe('complicated')
  })

  it('refuses a panel with only one member', async () => {
    const panel = await createPanel(ctx.db, sara, 'female')
    expect(await requestHold(ctx.db, panel.id, sara)).toEqual({
      ok: false,
      error: 'needs_two_members',
    })
  })

  it('refuses someone who is not a member', async () => {
    const panel = await createPanel(ctx.db, sara, 'female')
    expect(await requestHold(ctx.db, panel.id, ali)).toEqual({
      ok: false,
      error: 'not_member',
    })
  })

  it('refuses a second hold within 30 days', async () => {
    const panelId = await couple()
    await requestHold(ctx.db, panelId, sara)
    await requestHold(ctx.db, panelId, ali)
    await resumePanel(ctx.db, panelId, sara)
    expect(await requestHold(ctx.db, panelId, sara)).toEqual({ ok: false, error: 'cooldown' })
  })

  it('allows another hold after 30 days', async () => {
    const panelId = await couple()
    await requestHold(ctx.db, panelId, sara)
    await requestHold(ctx.db, panelId, ali)
    await resumePanel(ctx.db, panelId, sara)

    vi.useFakeTimers()
    vi.setSystemTime(new Date(Date.now() + 31 * 24 * 60 * 60 * 1000))
    expect(await requestHold(ctx.db, panelId, sara)).toEqual({ ok: true, status: 'waiting' })
  })
})

describe('resumePanel', () => {
  it('lets one partner resume alone', async () => {
    const panelId = await couple()
    await requestHold(ctx.db, panelId, sara)
    await requestHold(ctx.db, panelId, ali)
    expect(await resumePanel(ctx.db, panelId, ali)).toEqual({ ok: true, daysHeld: 0 })
    expect(await statusOf(panelId)).toBe('active')
  })

  it('reports the days held', async () => {
    const panelId = await couple()
    await requestHold(ctx.db, panelId, sara)
    await requestHold(ctx.db, panelId, ali)

    vi.useFakeTimers()
    vi.setSystemTime(new Date(Date.now() + 3 * 24 * 60 * 60 * 1000))
    expect(await resumePanel(ctx.db, panelId, sara)).toEqual({ ok: true, daysHeld: 3 })
  })

  it('clears both hold requests so the next hold needs two again', async () => {
    const panelId = await couple()
    await requestHold(ctx.db, panelId, sara)
    await requestHold(ctx.db, panelId, ali)
    await resumePanel(ctx.db, panelId, sara)

    vi.useFakeTimers()
    vi.setSystemTime(new Date(Date.now() + 31 * 24 * 60 * 60 * 1000))
    expect(await requestHold(ctx.db, panelId, sara)).toEqual({ ok: true, status: 'waiting' })
    expect(await statusOf(panelId)).toBe('active')
  })
})

describe('expireHolds', () => {
  it('auto-resumes a panel after 7 days', async () => {
    const panelId = await couple()
    await requestHold(ctx.db, panelId, sara)
    await requestHold(ctx.db, panelId, ali)

    const later = new Date(Date.now() + 8 * 24 * 60 * 60 * 1000)
    expect(await expireHolds(ctx.db, later)).toBe(1)
    expect(await statusOf(panelId)).toBe('active')
  })

  it('leaves a hold that has not run out', async () => {
    const panelId = await couple()
    await requestHold(ctx.db, panelId, sara)
    await requestHold(ctx.db, panelId, ali)

    const soon = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)
    expect(await expireHolds(ctx.db, soon)).toBe(0)
    expect(await statusOf(panelId)).toBe('complicated')
  })
})
