import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest'
import { eq } from 'drizzle-orm'
import { createTestDb } from '@/db/__tests__/testDb'
import { users, panels, panelMembers, events } from '@/db/schema'
import { createEvent } from '@/lib/calendar-service'
import { dueReminders, sendDueReminders } from '@/lib/reminders'
import { listUnread } from '@/lib/notification-service'
import { FakeSmsSender } from '@/lib/sms'

let ctx: Awaited<ReturnType<typeof createTestDb>>
let sara: string
let ali: string
let panelId: string

const NOW = new Date('2026-08-05T12:00:00Z')
const in30 = new Date(NOW.getTime() + 30 * 60_000)
const in3h = new Date(NOW.getTime() + 3 * 60 * 60_000)
const yesterday = new Date(NOW.getTime() - 24 * 60 * 60_000)

beforeAll(async () => {
  ctx = await createTestDb()
})
afterAll(async () => {
  await ctx.close()
})
beforeEach(async () => {
  process.env.SMS_PROVIDER = 'fake'
  delete process.env.SMS_REMINDERS
  await ctx.reset()

  const people = await ctx.db
    .insert(users)
    .values([
      { phone: '+989121111111', nickname: 'سارا', gender: 'female' },
      { phone: '+989122222222', nickname: 'علی', gender: 'male' },
    ])
    .returning()
  sara = people[0].id
  ali = people[1].id

  const [panel] = await ctx.db.insert(panels).values({ name: 'ما' }).returning()
  panelId = panel.id
  await ctx.db.insert(panelMembers).values([
    { panelId, userId: sara, role: 'a', gender: 'female' },
    { panelId, userId: ali, role: 'b', gender: 'male' },
  ])
})
afterEach(() => {
  delete process.env.SMS_REMINDERS
  delete process.env.SMS_PROVIDER
})

async function plan(title: string, at: Date, remindMinutesBefore?: number) {
  const r = await createEvent(ctx.db, {
    panelId,
    userId: sara,
    title,
    at,
    remindMinutesBefore,
  })
  if (!r.ok) throw new Error(`expected ok, got ${r.error}`)
  return r.event
}

describe('which reminders are due', () => {
  it('finds one whose window has opened', async () => {
    await plan('شام', in30, 60)
    expect(await dueReminders(ctx.db, NOW)).toHaveLength(1)
  })

  it('ignores one whose window has not opened yet', async () => {
    await plan('شام', in3h, 30)
    expect(await dueReminders(ctx.db, NOW)).toHaveLength(0)
  })

  it('ignores an event with no reminder asked for', async () => {
    await plan('شام', in30)
    expect(await dueReminders(ctx.db, NOW)).toHaveLength(0)
  })

  it('ignores something that already happened', async () => {
    await plan('دیروز', yesterday, 60)
    expect(await dueReminders(ctx.db, NOW)).toHaveLength(0)
  })
})

describe('sending', () => {
  it('notifies BOTH partners, not just whoever made it', async () => {
    await plan('شام', in30, 60)
    const result = await sendDueReminders(ctx.db, NOW)

    expect(result.notified).toBe(2)
    expect(await listUnread(ctx.db, sara)).toHaveLength(1)
    expect(await listUnread(ctx.db, ali)).toHaveLength(1)
  })

  it('carries the title so the notification can say what it is about', async () => {
    await plan('شام جمعه', in30, 60)
    await sendDueReminders(ctx.db, NOW)
    expect((await listUnread(ctx.db, ali))[0].payload).toBe('شام جمعه')
  })

  it('never sends the same reminder twice, even if the cron runs again', async () => {
    await plan('شام', in30, 60)
    await sendDueReminders(ctx.db, NOW)
    const second = await sendDueReminders(ctx.db, NOW)

    expect(second.notified).toBe(0)
    expect(await listUnread(ctx.db, sara)).toHaveLength(1)
  })

  it('stamps the event so it is no longer due', async () => {
    const event = await plan('شام', in30, 60)
    await sendDueReminders(ctx.db, NOW)
    const [row] = await ctx.db.select().from(events).where(eq(events.id, event.id))
    expect(row.remindedAt).not.toBeNull()
  })

  it('sends no SMS while the flag is off, and still notifies in-app', async () => {
    await plan('شام', in30, 60)
    const result = await sendDueReminders(ctx.db, NOW)
    expect(result.texted).toBe(0)
    expect(result.notified).toBe(2)
  })

  it('texts both partners when the flag is on — two messages, not one', async () => {
    process.env.SMS_REMINDERS = 'true'
    await plan('شام', in30, 60)
    const result = await sendDueReminders(ctx.db, NOW)
    expect(result.texted).toBe(2)
  })

  it('does nothing at all when there is nothing due', async () => {
    expect(await sendDueReminders(ctx.db, NOW)).toEqual({ notified: 0, texted: 0 })
  })
})

describe('the fake sender is what tests talk to', () => {
  it('exists, so no test ever reaches Kavenegar', () => {
    expect(new FakeSmsSender()).toBeDefined()
  })
})
