import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import sharp from 'sharp'
import { rm } from 'node:fs/promises'
import { eq } from 'drizzle-orm'
import { createTestDb } from '@/db/__tests__/testDb'
import { users, panels, panelMembers, journalEntries, photos } from '@/db/schema'
import {
  createEntry,
  listEntries,
  editEntry,
  deleteEntry,
  countEntries,
} from '@/lib/journal-service'
import { storePhoto } from '@/lib/photo-service'
import { getStorage } from '@/lib/storage'

const ROOT = '.storage-test-journal'

let ctx: Awaited<ReturnType<typeof createTestDb>>
let sara: string
let ali: string
let stranger: string
let panelId: string

const jpeg = () =>
  sharp({ create: { width: 400, height: 300, channels: 3, background: '#ff7eb6' } })
    .jpeg()
    .toBuffer()

beforeAll(async () => {
  process.env.STORAGE_ROOT = ROOT
  ctx = await createTestDb()
})

afterAll(async () => {
  await ctx.close()
  await rm(ROOT, { recursive: true, force: true })
  delete process.env.STORAGE_ROOT
})

beforeEach(async () => {
  await ctx.reset()
  await rm(ROOT, { recursive: true, force: true })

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

/** Entries created in one statement can share a timestamp; space them out. */
async function write(userId: string, body: string) {
  const r = await createEntry(ctx.db, { panelId, userId, body })
  if (!r.ok) throw new Error(`expected ok, got ${r.error}`)
  return r.entry
}

describe('who may do what to an entry', () => {
  it('lets a member write into the shared journal', async () => {
    const entry = await write(sara, 'امروز خوب بود')
    expect(entry.body).toBe('امروز خوب بود')
    expect(entry.authorUserId).toBe(sara)
  })

  it('refuses a stranger entirely', async () => {
    const r = await createEntry(ctx.db, { panelId, userId: stranger, body: 'سلام' })
    expect(r).toEqual({ ok: false, error: 'not_member' })
    expect(await ctx.db.select().from(journalEntries)).toHaveLength(0)
  })

  it('refuses an empty entry with no photo — there is nothing to save', async () => {
    const r = await createEntry(ctx.db, { panelId, userId: sara, body: '   ' })
    expect(r).toEqual({ ok: false, error: 'empty' })
  })

  it('lets the author edit their own entry and stamps editedAt', async () => {
    const entry = await write(sara, 'اولی')
    const r = await editEntry(ctx.db, { entryId: entry.id, userId: sara, body: 'دومی' })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.entry.body).toBe('دومی')
    expect(r.entry.edited).toBe(true)
  })

  it('refuses to let a partner edit words they did not write', async () => {
    const entry = await write(sara, 'مال منه')
    const r = await editEntry(ctx.db, { entryId: entry.id, userId: ali, body: 'دستکاری' })
    expect(r).toEqual({ ok: false, error: 'not_yours' })

    const [row] = await ctx.db.select().from(journalEntries).where(eq(journalEntries.id, entry.id))
    expect(row.body).toBe('مال منه')
  })

  it('lets the author delete their own entry', async () => {
    const entry = await write(sara, 'پاکش می‌کنم')
    expect(await deleteEntry(ctx.db, { entryId: entry.id, userId: sara })).toEqual({ ok: true })
  })

  it('refuses to let a partner delete words they did not write', async () => {
    const entry = await write(sara, 'مال منه')
    expect(await deleteEntry(ctx.db, { entryId: entry.id, userId: ali })).toEqual({
      ok: false,
      error: 'not_yours',
    })

    const [row] = await ctx.db.select().from(journalEntries).where(eq(journalEntries.id, entry.id))
    expect(row.body).toBe('مال منه')
    expect(row.deletedAt).toBeNull()
  })
})

describe('deleting leaves a mark, it does not erase history', () => {
  it('keeps the row for a text entry and clears only the words', async () => {
    const entry = await write(sara, 'یه چیزی که پشیمون شدم')
    await deleteEntry(ctx.db, { entryId: entry.id, userId: sara })

    const [row] = await ctx.db.select().from(journalEntries).where(eq(journalEntries.id, entry.id))
    expect(row).toBeDefined()
    expect(row.body).toBeNull()
    expect(row.deletedAt).not.toBeNull()
  })

  it('never returns the words of a deleted entry to any caller', async () => {
    const entry = await write(sara, 'حرفی که نباید می‌زدم')
    await deleteEntry(ctx.db, { entryId: entry.id, userId: sara })

    const page = await listEntries(ctx.db, { panelId, userId: ali })
    expect(JSON.stringify(page)).not.toContain('حرفی که نباید می‌زدم')
  })

  it('still shows the partner that something was there', async () => {
    const entry = await write(sara, 'یه چیزی')
    await deleteEntry(ctx.db, { entryId: entry.id, userId: sara })

    const page = await listEntries(ctx.db, { panelId, userId: ali })
    expect(page.entries).toHaveLength(1)
    expect(page.entries[0].deleted).toBe(true)
  })

  it('removes a photo outright — row, bytes and all', async () => {
    const stored = await storePhoto(ctx.db, {
      uploaderUserId: sara,
      bytes: await jpeg(),
      mime: 'image/jpeg',
    })
    if (!stored.ok) throw new Error('expected ok')
    const [photoRow] = await ctx.db.select().from(photos)

    const created = await createEntry(ctx.db, {
      panelId,
      userId: sara,
      photoId: stored.photoId,
    })
    if (!created.ok) throw new Error('expected ok')

    await deleteEntry(ctx.db, { entryId: created.entry.id, userId: sara })

    expect(await ctx.db.select().from(photos)).toHaveLength(0)
    expect(await getStorage().get(photoRow.fullKey)).toBeNull()
    expect(await getStorage().get(photoRow.thumbKey)).toBeNull()
    expect(await ctx.db.select().from(journalEntries)).toHaveLength(0)
  })
})

describe('reading a page at a time', () => {
  beforeEach(async () => {
    for (let i = 1; i <= 25; i++) await write(i % 2 ? sara : ali, `خاطره ${i}`)
  })

  it('returns newest first', async () => {
    const page = await listEntries(ctx.db, { panelId, userId: sara, limit: 3 })
    expect(page.entries.map((e) => e.body)).toEqual(['خاطره 25', 'خاطره 24', 'خاطره 23'])
  })

  it('says there is more behind this page', async () => {
    const page = await listEntries(ctx.db, { panelId, userId: sara, limit: 10 })
    expect(page.entries).toHaveLength(10)
    expect(page.hasMore).toBe(true)
  })

  it('says there is nothing more on the last page, so the button hides', async () => {
    const page = await listEntries(ctx.db, { panelId, userId: sara, limit: 30 })
    expect(page.entries).toHaveLength(25)
    expect(page.hasMore).toBe(false)
  })

  it('walks the whole journal with no duplicates and no gaps', async () => {
    const seen: string[] = []
    let before: string | undefined
    for (;;) {
      const page = await listEntries(ctx.db, { panelId, userId: sara, limit: 10, before })
      seen.push(...page.entries.map((e) => e.id))
      if (!page.hasMore) break
      before = page.entries[page.entries.length - 1].id
    }
    expect(seen).toHaveLength(25)
    expect(new Set(seen).size).toBe(25)
  })

  it('refuses to show the journal to a stranger', async () => {
    await expect(listEntries(ctx.db, { panelId, userId: stranger })).rejects.toThrow()
  })
})

describe('counting for the lock screen', () => {
  it('counts entries that exist', async () => {
    await write(sara, 'یک')
    await write(ali, 'دو')
    expect(await countEntries(ctx.db, panelId)).toBe(2)
  })

  it('does not count deleted ones — a marker is not a memory', async () => {
    const entry = await write(sara, 'یک')
    await write(ali, 'دو')
    await deleteEntry(ctx.db, { entryId: entry.id, userId: sara })
    expect(await countEntries(ctx.db, panelId)).toBe(1)
  })
})
