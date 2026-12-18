import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest'
import { eq } from 'drizzle-orm'
import { createTestDb } from '@/db/__tests__/testDb'
import { panels, users } from '@/db/schema'
import { createPanel, createInvite, acceptInvite } from '@/lib/panel-service'
import { getPanelSignals, getDashboard } from '@/lib/activity'
import { createEntry, deleteEntry } from '@/lib/journal-service'
import { createEvent } from '@/lib/calendar-service'
import { saveAvatarPart } from '@/lib/avatar'

let ctx: Awaited<ReturnType<typeof createTestDb>>
let sara: string
let ali: string
let reza: string

beforeAll(async () => {
  ctx = await createTestDb()
})
afterAll(async () => {
  await ctx.close()
})
beforeEach(async () => {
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

async function couple(name = 'ما دوتا') {
  const panel = await createPanel(ctx.db, sara, 'female', name)
  const invite = await createInvite(ctx.db, panel.id, sara)
  if ('error' in invite) throw new Error(invite.error)
  await acceptInvite(ctx.db, invite.token, ali, 'male')
  return panel.id
}

describe('getPanelSignals', () => {
  it('names the partner, not the viewer', async () => {
    const panelId = await couple()
    expect(await getPanelSignals(ctx.db, panelId, sara)).toMatchObject({
      panelName: 'ما دوتا',
      partnerName: 'علی',
    })
    expect(await getPanelSignals(ctx.db, panelId, ali)).toMatchObject({ partnerName: 'سارا' })
  })

  it('tells a stranger nothing at all', async () => {
    const panelId = await couple()
    expect(await getPanelSignals(ctx.db, panelId, reza)).toBeNull()
  })

  it('has no partner to name while the panel is waiting for one', async () => {
    const panel = await createPanel(ctx.db, sara, 'female', 'تنها')
    expect(await getPanelSignals(ctx.db, panel.id, sara)).toMatchObject({ partnerName: null })
  })

  it('reports counts, never content', async () => {
    const panelId = await couple()
    await createEntry(ctx.db, { panelId, userId: sara, body: 'یه خاطره' })
    const signals = await getPanelSignals(ctx.db, panelId, sara)
    expect(signals!.counts.memories).toBe(1)
    expect(JSON.stringify(signals)).not.toContain('یه خاطره')
  })

  it('counts nothing in an empty journal, so the lock screen hides the number', async () => {
    const panelId = await couple()
    expect((await getPanelSignals(ctx.db, panelId, sara))!.counts.memories).toBe(0)
  })

  it('stops counting an entry once its author deletes it', async () => {
    const panelId = await couple()
    const first = await createEntry(ctx.db, { panelId, userId: sara, body: 'یک' })
    await createEntry(ctx.db, { panelId, userId: sara, body: 'دو' })
    if (!first.ok) throw new Error('expected ok')

    await deleteEntry(ctx.db, { entryId: first.entry.id, userId: sara })

    expect((await getPanelSignals(ctx.db, panelId, sara))!.counts.memories).toBe(1)
  })
})

const DAY = 86_400_000

describe('getDashboard', () => {
  afterEach(() => {
    delete process.env.PAY_CARD_TO_CARD
  })

  it('tells a stranger nothing at all', async () => {
    expect(await getDashboard(ctx.db, await couple(), reza)).toBeNull()
  })

  it('counts the days from when they started dating', async () => {
    const panelId = await couple()
    await ctx.db
      .update(panels)
      .set({ startedDatingAt: new Date(Date.now() - 10 * DAY) })
      .where(eq(panels.id, panelId))

    expect((await getDashboard(ctx.db, panelId, sara))!.daysTogether).toBe(10)
  })

  it('falls back to the day the panel was made, when nobody set a date', async () => {
    const panelId = await couple()
    // Created just now, so they are on day zero — not null, and never negative.
    expect((await getDashboard(ctx.db, panelId, sara))!.daysTogether).toBe(0)
  })

  it('shows the next plan and skips the ones that already happened', async () => {
    const panelId = await couple()
    await createEvent(ctx.db, {
      panelId,
      userId: sara,
      title: 'شام دیشب',
      at: new Date(Date.now() - DAY),
    })
    await createEvent(ctx.db, {
      panelId,
      userId: sara,
      title: 'سینما فردا',
      at: new Date(Date.now() + DAY),
    })
    await createEvent(ctx.db, {
      panelId,
      userId: sara,
      title: 'سفر ماه بعد',
      at: new Date(Date.now() + 30 * DAY),
    })

    const dash = await getDashboard(ctx.db, panelId, sara)
    expect(dash!.nextPlan?.title).toBe('سینما فردا')
  })

  it('has no next plan when there is nothing coming', async () => {
    expect((await getDashboard(ctx.db, await couple(), sara))!.nextPlan).toBeNull()
  })

  it('shows the latest journal entry to a member who is entitled to it', async () => {
    const panelId = await couple()
    await createEntry(ctx.db, { panelId, userId: sara, body: 'خاطره اول' })
    await createEntry(ctx.db, { panelId, userId: ali, body: 'خاطره دوم' })

    const dash = await getDashboard(ctx.db, panelId, sara)
    expect(dash!.latestEntry?.body).toBe('خاطره دوم')
    expect(dash!.memories).toBe(2)
  })

  it('sends an unentitled member the count and not one word of it', async () => {
    const panelId = await couple()
    await createEntry(ctx.db, { panelId, userId: sara, body: 'خاطره خصوصی' })

    // The entry is written while nothing is chargeable, and then a payment
    // method goes live — which is exactly how a real subscription lapses:
    // the memories already exist and access to them stops.
    process.env.PAY_CARD_TO_CARD = 'true'

    const dash = await getDashboard(ctx.db, panelId, sara)

    // This is the one place the dashboard could leak what the panel screen
    // carefully withholds, so the assertion is on the whole payload.
    expect(dash!.latestEntry).toBeNull()
    expect(dash!.memories).toBe(1)
    expect(JSON.stringify(dash)).not.toContain('خاطره خصوصی')
  })

  it('carries both avatars, named', async () => {
    const panelId = await couple()
    await saveAvatarPart(ctx.db, { userId: sara, part: 'hairShape', value: 'long' })

    const dash = await getDashboard(ctx.db, panelId, sara)

    expect(dash!.people).toHaveLength(2)
    // Me first: it is my screen.
    expect(dash!.people[0]).toMatchObject({ userId: sara, nickname: 'سارا', isMe: true })
    expect(dash!.people[0].avatar.hairShape).toBe('long')
    expect(dash!.people[1]).toMatchObject({ userId: ali, nickname: 'علی', isMe: false })
    expect(dash!.people[1].avatar.hairShape).toBeNull()
  })

  it('renders for a panel with nothing in it and nobody else in it yet', async () => {
    const panel = await createPanel(ctx.db, sara, 'female', 'تنها')

    const dash = await getDashboard(ctx.db, panel.id, sara)

    expect(dash).toMatchObject({ nextPlan: null, latestEntry: null, memories: 0 })
    expect(dash!.people).toHaveLength(1)
  })
})
