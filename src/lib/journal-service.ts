import { and, count, desc, eq, isNull, lt, or, sql } from 'drizzle-orm'
import { journalEntries } from '@/db/schema'
import { canAccessPanel, canWrite } from '@/lib/access'
import { deletePhoto } from '@/lib/photo-service'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Db = any

const DEFAULT_LIMIT = 20

export type JournalEntry = {
  id: string
  authorUserId: string
  body: string | null
  photoId: string | null
  deleted: boolean
  edited: boolean
  createdAt: Date
}

type Fail = { ok: false; error: string }

/**
 * What a caller is allowed to see of a row.
 *
 * A deleted entry keeps its place in the timeline and loses everything else.
 * The body is already null in the database, but this is the layer that
 * guarantees it — nothing above here has to remember the rule.
 */
function toEntry(row: any): JournalEntry {
  const deleted = row.deletedAt !== null
  return {
    id: row.id,
    authorUserId: row.authorUserId,
    body: deleted ? null : row.body,
    photoId: deleted ? null : row.photoId,
    deleted,
    edited: row.editedAt !== null,
    createdAt: row.createdAt,
  }
}

export async function createEntry(
  db: Db,
  {
    panelId,
    userId,
    body,
    photoId,
  }: { panelId: string; userId: string; body?: string; photoId?: string },
): Promise<{ ok: true; entry: JournalEntry } | Fail> {
  const write = await canWrite(db, panelId, userId)
  if (!write.allowed) return { ok: false, error: write.reason }

  const trimmed = body?.trim() ?? ''
  if (!trimmed && !photoId) return { ok: false, error: 'empty' }

  const [row] = await db
    .insert(journalEntries)
    .values({
      panelId,
      authorUserId: userId,
      body: trimmed || null,
      photoId: photoId ?? null,
    })
    .returning()

  return { ok: true, entry: toEntry(row) }
}

/**
 * One page, newest first.
 *
 * `before` is the id of the oldest entry the caller already has — "give me
 * what is older than this". The cursor compares on `(createdAt, id)` rather
 * than `createdAt` alone, because two entries written in the same second
 * would otherwise be skipped or repeated.
 */
export async function listEntries(
  db: Db,
  {
    panelId,
    userId,
    limit = DEFAULT_LIMIT,
    before,
  }: { panelId: string; userId: string; limit?: number; before?: string },
): Promise<{ entries: JournalEntry[]; hasMore: boolean }> {
  const access = await canAccessPanel(db, panelId, userId)
  if (!access.allowed) throw new Error(access.reason)

  let cursor
  if (before) {
    const [row] = await db
      .select()
      .from(journalEntries)
      .where(eq(journalEntries.id, before))
      .limit(1)
    if (row) {
      cursor = or(
        lt(journalEntries.createdAt, row.createdAt),
        and(eq(journalEntries.createdAt, row.createdAt), lt(journalEntries.id, row.id)),
      )
    }
  }

  // One more than asked for: if it comes back, there is another page.
  const rows = await db
    .select()
    .from(journalEntries)
    .where(cursor ? and(eq(journalEntries.panelId, panelId), cursor) : eq(journalEntries.panelId, panelId))
    .orderBy(desc(journalEntries.createdAt), desc(journalEntries.id))
    .limit(limit + 1)

  const hasMore = rows.length > limit
  return { entries: rows.slice(0, limit).map(toEntry), hasMore }
}

/** Your own words only. Nobody rewrites their partner's. */
export async function editEntry(
  db: Db,
  { entryId, userId, body }: { entryId: string; userId: string; body: string },
): Promise<{ ok: true; entry: JournalEntry } | Fail> {
  const [row] = await db.select().from(journalEntries).where(eq(journalEntries.id, entryId)).limit(1)
  if (!row) return { ok: false, error: 'not_found' }
  if (row.authorUserId !== userId) return { ok: false, error: 'not_yours' }
  if (row.deletedAt) return { ok: false, error: 'already_deleted' }

  const trimmed = body.trim()
  if (!trimmed) return { ok: false, error: 'empty' }

  const [updated] = await db
    .update(journalEntries)
    .set({ body: trimmed, editedAt: new Date() })
    .where(eq(journalEntries.id, entryId))
    .returning()

  return { ok: true, entry: toEntry(updated) }
}

/**
 * Your own entry only — you cannot take back what your partner wrote.
 *
 * Text leaves a marker: the row stays, the words go, and the timeline shows a
 * greyed «پیام حذف شد» so your partner sees that something was removed rather
 * than finding a silent hole. A photo goes for real — bytes cost money every
 * month and a grey box is not a memory.
 */
export async function deleteEntry(
  db: Db,
  { entryId, userId }: { entryId: string; userId: string },
): Promise<{ ok: true } | Fail> {
  const [row] = await db.select().from(journalEntries).where(eq(journalEntries.id, entryId)).limit(1)
  if (!row) return { ok: false, error: 'not_found' }
  if (row.authorUserId !== userId) return { ok: false, error: 'not_yours' }
  if (row.deletedAt) return { ok: true }

  if (row.photoId) {
    await db.delete(journalEntries).where(eq(journalEntries.id, entryId))
    await deletePhoto(db, row.photoId)
    return { ok: true }
  }

  await db
    .update(journalEntries)
    .set({ body: null, deletedAt: new Date() })
    .where(eq(journalEntries.id, entryId))

  return { ok: true }
}

/**
 * What the lock screen counts. Deleted entries are not memories, so a partner
 * who deletes three things does not inflate the number someone is being asked
 * to pay to read.
 */
export async function countEntries(db: Db, panelId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(journalEntries)
    .where(and(eq(journalEntries.panelId, panelId), isNull(journalEntries.deletedAt)))

  return Number(row?.n ?? 0)
}
