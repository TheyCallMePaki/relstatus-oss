import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import { createTestDb } from '@/db/__tests__/testDb'
import { users } from '@/db/schema'
import { notify, listUnread, markAllRead } from '@/lib/notification-service'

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

describe('notifications', () => {
  it('writes one and hands it back unread', async () => {
    await notify(ctx.db, { userId: sara, kind: 'event_soon', payload: 'شام' })
    const unread = await listUnread(ctx.db, sara)
    expect(unread).toHaveLength(1)
    expect(unread[0].payload).toBe('شام')
  })

  it('never leaks one person’s notifications to the other', async () => {
    await notify(ctx.db, { userId: sara, kind: 'event_soon', payload: 'مال ساراست' })
    expect(await listUnread(ctx.db, ali)).toHaveLength(0)
  })

  it('returns newest first', async () => {
    await notify(ctx.db, { userId: sara, kind: 'event_soon', payload: 'اولی' })
    await notify(ctx.db, { userId: sara, kind: 'partner_wrote', payload: 'دومی' })
    const unread = await listUnread(ctx.db, sara)
    expect(unread[0].payload).toBe('دومی')
  })

  it('stores the variable part, never a rendered sentence', async () => {
    // Someone may switch language between being notified and reading it.
    const n = await notify(ctx.db, { userId: sara, kind: 'event_soon', payload: 'شام جمعه' })
    expect(n.payload).toBe('شام جمعه')
    expect(n.kind).toBe('event_soon')
  })

  it('clears them when read', async () => {
    await notify(ctx.db, { userId: sara, kind: 'event_soon' })
    await markAllRead(ctx.db, sara)
    expect(await listUnread(ctx.db, sara)).toHaveLength(0)
  })

  it('is safe to mark read twice', async () => {
    await notify(ctx.db, { userId: sara, kind: 'event_soon' })
    await markAllRead(ctx.db, sara)
    await expect(markAllRead(ctx.db, sara)).resolves.toBeUndefined()
  })

  it('marking one person read leaves the other alone', async () => {
    await notify(ctx.db, { userId: sara, kind: 'event_soon' })
    await notify(ctx.db, { userId: ali, kind: 'event_soon' })
    await markAllRead(ctx.db, sara)
    expect(await listUnread(ctx.db, ali)).toHaveLength(1)
  })
})
