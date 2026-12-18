import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import { createTestDb } from '@/db/__tests__/testDb'
import { eq } from 'drizzle-orm'
import { users, panels, panelMembers, events } from '@/db/schema'
import { createEvent, listMonth, deleteEvent } from '@/lib/calendar-service'
import { fromJalali } from '@/lib/jalali'

let ctx: Awaited<ReturnType<typeof createTestDb>>
let sara: string
let ali: string
let stranger: string
let panelId: string

beforeAll(async () => {
  ctx = await createTestDb()
})
afterAll(async () => {
  await ctx.close()
})

beforeEach(async () => {
  await ctx.reset()
  const people = await ctx.db
    .insert(users)
    .values([
      { phone: '+989121111111', nickname: 'سارا', gender: 'female' },
      { phone: '+989122222222', nickname: 'علی', gender: 'male' },
      { phone: '+989123333333', nickname: 'غریبه', gender: 'male' },
    ])
    .returning()
  sara = people[0].id
  ali = people[1].id
  stranger = people[2].id

  const [panel] = await ctx.db.insert(panels).values({ name: 'ما' }).returning()
  panelId = panel.id
  await ctx.db.insert(panelMembers).values([
    { panelId, userId: sara, role: 'a', gender: 'female' },
    { panelId, userId: ali, role: 'b', gender: 'male' },
  ])
})

async function plan(userId: string, title: string, at: Date) {
  const r = await createEvent(ctx.db, { panelId, userId, title, at })
  if (!r.ok) throw new Error(`expected ok, got ${r.error}`)
  return r.event
}

describe('adding a plan', () => {
  it('lets a member add one', async () => {
    const event = await plan(sara, 'شام جمعه', fromJalali(1405, 5, 10))
    expect(event.title).toBe('شام جمعه')
    expect(event.createdByUserId).toBe(sara)
  })

  it('refuses a stranger', async () => {
    const r = await createEvent(ctx.db, {
      panelId,
      userId: stranger,
      title: 'نفوذ',
      at: fromJalali(1405, 5, 10),
    })
    expect(r).toEqual({ ok: false, error: 'not_member' })
    expect(await ctx.db.select().from(events)).toHaveLength(0)
  })

  it('refuses an event with no title', async () => {
    const r = await createEvent(ctx.db, {
      panelId,
      userId: sara,
      title: '   ',
      at: fromJalali(1405, 5, 10),
    })
    expect(r).toEqual({ ok: false, error: 'empty' })
  })
})

describe('deleting a plan', () => {
  it('lets the person who made it delete it', async () => {
    const event = await plan(sara, 'شام', fromJalali(1405, 5, 10))
    expect(await deleteEvent(ctx.db, { eventId: event.id, userId: sara })).toEqual({ ok: true })
  })

  it('lets the OTHER partner delete it too — a plan is shared', async () => {
    const event = await plan(sara, 'شام', fromJalali(1405, 5, 10))
    expect(await deleteEvent(ctx.db, { eventId: event.id, userId: ali })).toEqual({ ok: true })
    expect(await ctx.db.select().from(events)).toHaveLength(0)
  })

  it('refuses a stranger', async () => {
    const event = await plan(sara, 'شام', fromJalali(1405, 5, 10))
    expect(await deleteEvent(ctx.db, { eventId: event.id, userId: stranger })).toEqual({
      ok: false,
      error: 'not_member',
    })
    expect(await ctx.db.select().from(events)).toHaveLength(1)
  })

  it('really removes it — a cancelled plan leaves no marker', async () => {
    const event = await plan(sara, 'شام', fromJalali(1405, 5, 10))
    await deleteEvent(ctx.db, { eventId: event.id, userId: ali })
    expect(await ctx.db.select().from(events)).toHaveLength(0)
  })
})

describe('reading a month', () => {
  it('returns only what falls inside the Jalali month asked for', async () => {
    await plan(sara, 'آخر اسفند', fromJalali(1404, 12, 29))
    await plan(ali, 'اول فروردین', fromJalali(1405, 1, 1))
    await plan(sara, 'وسط فروردین', fromJalali(1405, 1, 15))

    const month = await listMonth(ctx.db, { panelId, userId: sara, jy: 1405, jm: 1 })
    expect(month.events.map((e) => e.title)).toEqual(['اول فروردین', 'وسط فروردین'])
  })

  it('returns them in the order they happen', async () => {
    await plan(sara, 'دوم', fromJalali(1405, 5, 20))
    await plan(sara, 'اول', fromJalali(1405, 5, 2))

    const month = await listMonth(ctx.db, { panelId, userId: sara, jy: 1405, jm: 5 })
    expect(month.events.map((e) => e.title)).toEqual(['اول', 'دوم'])
  })

  it('includes the very last day of the month', async () => {
    await plan(sara, 'آخرین روز', fromJalali(1405, 1, 31))
    const month = await listMonth(ctx.db, { panelId, userId: sara, jy: 1405, jm: 1 })
    expect(month.events).toHaveLength(1)
  })

  it('shows both partners the same month', async () => {
    await plan(sara, 'مال هردومون', fromJalali(1405, 5, 10))
    const hers = await listMonth(ctx.db, { panelId, userId: sara, jy: 1405, jm: 5 })
    const his = await listMonth(ctx.db, { panelId, userId: ali, jy: 1405, jm: 5 })
    expect(his.events).toEqual(hers.events)
  })

  it('refuses a stranger', async () => {
    await expect(
      listMonth(ctx.db, { panelId, userId: stranger, jy: 1405, jm: 5 }),
    ).rejects.toThrow()
  })
})

describe('birthdays', () => {
  async function setBirthday(userId: string, iso: string) {
    await ctx.db.update(users).set({ birthDate: iso }).where(eq(users.id, userId))
  }

  it('shows up in the month it falls in, every year', async () => {
    // 1996-05-20 is 1375-02-31 — Ordibehesht.
    await setBirthday(sara, '1996-05-20')
    const month = await listMonth(ctx.db, { panelId, userId: sara, jy: 1405, jm: 2 })
    expect(month.birthdays).toHaveLength(1)
    expect(month.birthdays[0].nickname).toBe('سارا')
  })

  it('does not show up in a month it does not fall in', async () => {
    await setBirthday(sara, '1996-05-20')
    const month = await listMonth(ctx.db, { panelId, userId: sara, jy: 1405, jm: 7 })
    expect(month.birthdays).toHaveLength(0)
  })

  it('is visible to the partner too, not only to whose birthday it is', async () => {
    await setBirthday(sara, '1996-05-20')
    const his = await listMonth(ctx.db, { panelId, userId: ali, jy: 1405, jm: 2 })
    expect(his.birthdays[0].nickname).toBe('سارا')
  })

  it('produces nothing for someone who never gave one', async () => {
    const month = await listMonth(ctx.db, { panelId, userId: sara, jy: 1405, jm: 2 })
    expect(month.birthdays).toHaveLength(0)
  })

  it('shows both partners when both have one', async () => {
    await setBirthday(sara, '1996-05-20')
    await setBirthday(ali, '1994-05-05')
    const month = await listMonth(ctx.db, { panelId, userId: sara, jy: 1405, jm: 2 })
    expect(month.birthdays).toHaveLength(2)
  })

  it('lands an Esfand 30 birthday on Esfand 29 in a year that has no 30th', async () => {
    // 1403 is a leap year, so 1403-12-30 exists.
    await setBirthday(sara, '2025-03-20')
    const month = await listMonth(ctx.db, { panelId, userId: sara, jy: 1404, jm: 12 })
    expect(month.birthdays).toHaveLength(1)
    expect(month.birthdays[0].jd).toBe(29)
  })
})
