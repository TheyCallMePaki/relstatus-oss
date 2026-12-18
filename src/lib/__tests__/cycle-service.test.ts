import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest'
import { createTestDb } from '@/db/__tests__/testDb'
import { users } from '@/db/schema'
import { createPanel, createInvite, acceptInvite } from '@/lib/panel-service'
import {
  logPeriod,
  endPeriod,
  listCycle,
  writeCycleNote,
  deleteCycleNote,
} from '@/lib/cycle-service'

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
afterEach(() => {
  delete process.env.PAY_CARD_TO_CARD
})

/** Sara is the female member; Ali is the male one. */
async function couple() {
  const panel = await createPanel(ctx.db, sara, 'female', 'ما دوتا')
  const invite = await createInvite(ctx.db, panel.id, sara)
  if ('error' in invite) throw new Error(invite.error)
  await acceptInvite(ctx.db, invite.token, ali, 'male')
  return panel.id
}

describe('logging a period', () => {
  it('is hers to log', async () => {
    const panelId = await couple()

    const result = await logPeriod(ctx.db, { panelId, userId: sara, startedOn: '2026-08-01' })

    expect(result.ok).toBe(true)
  })

  it('is not his, even calling the service directly', async () => {
    // Enforced here and not in the UI: a route is one bug away from being
    // called by anyone.
    const panelId = await couple()

    const result = await logPeriod(ctx.db, { panelId, userId: ali, startedOn: '2026-08-01' })

    expect(result).toEqual({ ok: false, error: 'not_hers' })
  })

  it('is nobody else\'s, and tells them nothing about why', async () => {
    const panelId = await couple()

    expect(await logPeriod(ctx.db, { panelId, userId: reza, startedOn: '2026-08-01' })).toEqual({
      ok: false,
      error: 'not_member',
    })
  })

  it('refuses a date that is not a date', async () => {
    const panelId = await couple()

    expect(await logPeriod(ctx.db, { panelId, userId: sara, startedOn: 'دیروز' })).toEqual({
      ok: false,
      error: 'bad_date',
    })
  })

  it('will not open a second period while one is still open', async () => {
    const panelId = await couple()
    await logPeriod(ctx.db, { panelId, userId: sara, startedOn: '2026-08-01' })

    expect(await logPeriod(ctx.db, { panelId, userId: sara, startedOn: '2026-08-03' })).toEqual({
      ok: false,
      error: 'already_open',
    })
  })
})

describe('ending a period', () => {
  it('is hers to end', async () => {
    const panelId = await couple()
    const open = await logPeriod(ctx.db, { panelId, userId: sara, startedOn: '2026-08-01' })
    if (!open.ok) throw new Error('expected ok')

    const result = await endPeriod(ctx.db, {
      panelId,
      userId: sara,
      periodId: open.period.id,
      endedOn: '2026-08-06',
    })

    expect(result.ok).toBe(true)
  })

  it('is not his', async () => {
    const panelId = await couple()
    const open = await logPeriod(ctx.db, { panelId, userId: sara, startedOn: '2026-08-01' })
    if (!open.ok) throw new Error('expected ok')

    expect(
      await endPeriod(ctx.db, {
        panelId,
        userId: ali,
        periodId: open.period.id,
        endedOn: '2026-08-06',
      }),
    ).toEqual({ ok: false, error: 'not_hers' })
  })

  it('cannot end before it started', async () => {
    const panelId = await couple()
    const open = await logPeriod(ctx.db, { panelId, userId: sara, startedOn: '2026-08-01' })
    if (!open.ok) throw new Error('expected ok')

    expect(
      await endPeriod(ctx.db, {
        panelId,
        userId: sara,
        periodId: open.period.id,
        endedOn: '2026-07-31',
      }),
    ).toEqual({ ok: false, error: 'bad_date' })
  })
})

describe('reading the cycle', () => {
  it('shows her the open period and the ones before it', async () => {
    const panelId = await couple()
    const first = await logPeriod(ctx.db, { panelId, userId: sara, startedOn: '2026-06-24' })
    if (!first.ok) throw new Error('expected ok')
    await endPeriod(ctx.db, {
      panelId,
      userId: sara,
      periodId: first.period.id,
      endedOn: '2026-06-29',
    })
    await logPeriod(ctx.db, { panelId, userId: sara, startedOn: '2026-08-01' })

    const cycle = await listCycle(ctx.db, { panelId, userId: sara })

    expect(cycle!.visible).toBe(true)
    expect(cycle!.current?.startedOn).toBe('2026-08-01')
    // Past periods are the quiet grey context behind a tap — present, in order,
    // most recent first.
    expect(cycle!.past.map((p) => p.startedOn)).toEqual(['2026-06-24'])
    expect(cycle!.past[0].endedOn).toBe('2026-06-29')
  })

  it('shows him exactly what it shows her — this is one shared record', async () => {
    const panelId = await couple()
    await logPeriod(ctx.db, { panelId, userId: sara, startedOn: '2026-08-01' })

    const hers = await listCycle(ctx.db, { panelId, userId: sara })
    const his = await listCycle(ctx.db, { panelId, userId: ali })

    expect(his).toEqual(hers)
  })

  it('gives him an honest empty state before she has logged anything', async () => {
    const panelId = await couple()

    const cycle = await listCycle(ctx.db, { panelId, userId: ali })

    // Not null and not an error: the screen says there is nothing yet, because
    // a blank screen with no explanation reads as broken.
    expect(cycle).toEqual({ visible: true, current: null, past: [] })
  })

  it('tells a stranger nothing at all', async () => {
    expect(await listCycle(ctx.db, { panelId: await couple(), userId: reza })).toBeNull()
  })

  it('gives an unentitled member nothing — no dates, no count, no shape', async () => {
    const panelId = await couple()
    await logPeriod(ctx.db, { panelId, userId: sara, startedOn: '2026-08-01' })

    // The cycle is the most private surface in the product: it greys out
    // entirely rather than teasing a count the way the journal does.
    process.env.PAY_CARD_TO_CARD = 'true'
    const cycle = await listCycle(ctx.db, { panelId, userId: ali })

    expect(cycle).toEqual({ visible: false, current: null, past: [] })
    expect(JSON.stringify(cycle)).not.toContain('2026-08-01')
  })
})

/** A couple with one open period, which is what a thread hangs off. */
async function coupleWithPeriod() {
  const panelId = await couple()
  const open = await logPeriod(ctx.db, { panelId, userId: sara, startedOn: '2026-08-01' })
  if (!open.ok) throw new Error('expected ok')
  return { panelId, periodId: open.period.id }
}

async function threadOf(panelId: string, userId: string) {
  const cycle = await listCycle(ctx.db, { panelId, userId })
  return cycle!.current!.notes
}

describe('her notes and his replies', () => {
  it('lets her write a note during her period', async () => {
    const { panelId, periodId } = await coupleWithPeriod()

    const result = await writeCycleNote(ctx.db, {
      panelId,
      periodId,
      userId: sara,
      body: 'کمرم درد می‌کنه',
    })

    expect(result.ok).toBe(true)
    expect(await threadOf(panelId, sara)).toMatchObject([
      { authorUserId: sara, body: 'کمرم درد می‌کنه' },
    ])
  })

  it('lets him reply once there is something to reply to', async () => {
    const { panelId, periodId } = await coupleWithPeriod()
    await writeCycleNote(ctx.db, { panelId, periodId, userId: sara, body: 'کمرم درد می‌کنه' })

    const result = await writeCycleNote(ctx.db, {
      panelId,
      periodId,
      userId: ali,
      body: 'برات چایی بیارم؟',
    })

    expect(result.ok).toBe(true)
    // One thread, in the order it was said.
    expect((await threadOf(panelId, ali)).map((n) => n.authorUserId)).toEqual([sara, ali])
  })

  it('does not let him start the thread — a reply needs something to reply to', async () => {
    const { panelId, periodId } = await coupleWithPeriod()

    expect(
      await writeCycleNote(ctx.db, { panelId, periodId, userId: ali, body: 'چطوری؟' }),
    ).toEqual({ ok: false, error: 'nothing_to_reply_to' })
  })

  it('lets her read his replies', async () => {
    const { panelId, periodId } = await coupleWithPeriod()
    await writeCycleNote(ctx.db, { panelId, periodId, userId: sara, body: 'حالم بده' })
    await writeCycleNote(ctx.db, { panelId, periodId, userId: ali, body: 'کنارتم' })

    expect((await threadOf(panelId, sara)).map((n) => n.body)).toEqual(['حالم بده', 'کنارتم'])
  })

  it('wants actual words', async () => {
    const { panelId, periodId } = await coupleWithPeriod()

    expect(
      await writeCycleNote(ctx.db, { panelId, periodId, userId: sara, body: '   ' }),
    ).toEqual({ ok: false, error: 'empty' })
  })

  it('lets nobody outside the panel write in it', async () => {
    const { panelId, periodId } = await coupleWithPeriod()

    expect(
      await writeCycleNote(ctx.db, { panelId, periodId, userId: reza, body: 'سلام' }),
    ).toEqual({ ok: false, error: 'not_member' })
  })
})

describe('deleting a note', () => {
  it('is hers to delete, and leaves a marker where it was', async () => {
    const { panelId, periodId } = await coupleWithPeriod()
    const note = await writeCycleNote(ctx.db, {
      panelId,
      periodId,
      userId: sara,
      body: 'یه چیز خصوصی',
    })
    if (!note.ok) throw new Error('expected ok')

    expect(await deleteCycleNote(ctx.db, { noteId: note.note.id, userId: sara })).toEqual({
      ok: true,
    })

    // Same rule as the journal: her partner sees that something was removed
    // rather than finding a silent hole, and the words are gone.
    const thread = await threadOf(panelId, ali)
    expect(thread).toHaveLength(1)
    expect(thread[0]).toMatchObject({ deleted: true, body: null })
    expect(JSON.stringify(thread)).not.toContain('یه چیز خصوصی')
  })

  it('is never his to delete — not her note, not her thread', async () => {
    const { panelId, periodId } = await coupleWithPeriod()
    const note = await writeCycleNote(ctx.db, { panelId, periodId, userId: sara, body: 'مال من' })
    if (!note.ok) throw new Error('expected ok')

    expect(await deleteCycleNote(ctx.db, { noteId: note.note.id, userId: ali })).toEqual({
      ok: false,
      error: 'not_yours',
    })
    expect((await threadOf(panelId, sara))[0].body).toBe('مال من')
  })

  it('lets him take back his own reply, and nothing else', async () => {
    // Your own words only, both sides — the same rule the journal has.
    const { panelId, periodId } = await coupleWithPeriod()
    await writeCycleNote(ctx.db, { panelId, periodId, userId: sara, body: 'حالم بده' })
    const reply = await writeCycleNote(ctx.db, {
      panelId,
      periodId,
      userId: ali,
      body: 'اشتباه نوشتم',
    })
    if (!reply.ok) throw new Error('expected ok')

    expect(await deleteCycleNote(ctx.db, { noteId: reply.note.id, userId: ali })).toEqual({
      ok: true,
    })
    expect((await threadOf(panelId, sara))[1]).toMatchObject({ deleted: true, body: null })
  })

  it('is not hers to delete either, when the words are his', async () => {
    const { panelId, periodId } = await coupleWithPeriod()
    await writeCycleNote(ctx.db, { panelId, periodId, userId: sara, body: 'حالم بده' })
    const reply = await writeCycleNote(ctx.db, { panelId, periodId, userId: ali, body: 'کنارتم' })
    if (!reply.ok) throw new Error('expected ok')

    expect(await deleteCycleNote(ctx.db, { noteId: reply.note.id, userId: sara })).toEqual({
      ok: false,
      error: 'not_yours',
    })
  })

  it('tells a stranger nothing about a note they cannot touch', async () => {
    const { panelId, periodId } = await coupleWithPeriod()
    const note = await writeCycleNote(ctx.db, { panelId, periodId, userId: sara, body: 'مال من' })
    if (!note.ok) throw new Error('expected ok')

    expect(await deleteCycleNote(ctx.db, { noteId: note.note.id, userId: reza })).toEqual({
      ok: false,
      error: 'not_yours',
    })
  })
})
