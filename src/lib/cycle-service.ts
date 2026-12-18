import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm'
import { cycleNotes, cyclePeriods, panelMembers } from '@/db/schema'
import { canWrite } from '@/lib/access'
import { getPanelAccess } from '@/lib/entitlement'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Db = any

export type CycleNote = {
  id: string
  authorUserId: string
  body: string | null
  deleted: boolean
  createdAt: Date
}

export type CyclePeriod = {
  id: string
  /** 'YYYY-MM-DD', Gregorian. Jalali is a rendering concern. */
  startedOn: string
  endedOn: string | null
  notes: CycleNote[]
}

export type Cycle = {
  /**
   * False for a member without a subscription. The cycle is the most private
   * surface in the product: it greys out entirely rather than teasing a count
   * the way the journal does, so there is nothing here to render from.
   */
  visible: boolean
  current: CyclePeriod | null
  /** Most recent first. The quiet grey context behind a tap. */
  past: CyclePeriod[]
}

type Fail = { ok: false; error: string }

const NOTHING: Cycle = { visible: false, current: null, past: [] }

/** 'YYYY-MM-DD' and a day that actually exists — 2026-02-31 is not a date. */
function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const at = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === value
}

/**
 * Only the female member may log.
 *
 * Enforced here rather than in the UI, because a route is one bug away from
 * being called by anyone. Gender comes off the membership row, which is where
 * it was chosen when they joined.
 */
async function hers(db: Db, panelId: string, userId: string): Promise<Fail | { ok: true }> {
  const write = await canWrite(db, panelId, userId)
  if (!write.allowed) return { ok: false, error: write.reason }

  const [member] = await db
    .select({ gender: panelMembers.gender })
    .from(panelMembers)
    .where(and(eq(panelMembers.panelId, panelId), eq(panelMembers.userId, userId)))
    .limit(1)
  if (!member) return { ok: false, error: 'not_member' }
  if (member.gender !== 'female') return { ok: false, error: 'not_hers' }

  return { ok: true }
}

function toPeriod(row: any, notes: CycleNote[] = []): CyclePeriod {
  return {
    id: row.id,
    startedOn: row.startedOn,
    endedOn: row.endedOn ?? null,
    notes,
  }
}

export async function logPeriod(
  db: Db,
  { panelId, userId, startedOn }: { panelId: string; userId: string; startedOn: string },
): Promise<{ ok: true; period: CyclePeriod } | Fail> {
  const allowed = await hers(db, panelId, userId)
  if (!allowed.ok) return allowed
  if (!isDate(startedOn)) return { ok: false, error: 'bad_date' }

  // One open period at a time. Two would make "where is she right now" a
  // question with two answers.
  const [open] = await db
    .select()
    .from(cyclePeriods)
    .where(and(eq(cyclePeriods.panelId, panelId), isNull(cyclePeriods.endedOn)))
    .limit(1)
  if (open) return { ok: false, error: 'already_open' }

  const [row] = await db.insert(cyclePeriods).values({ panelId, startedOn }).returning()
  return { ok: true, period: toPeriod(row) }
}

export async function endPeriod(
  db: Db,
  {
    panelId,
    userId,
    periodId,
    endedOn,
  }: { panelId: string; userId: string; periodId: string; endedOn: string },
): Promise<{ ok: true; period: CyclePeriod } | Fail> {
  const allowed = await hers(db, panelId, userId)
  if (!allowed.ok) return allowed
  if (!isDate(endedOn)) return { ok: false, error: 'bad_date' }

  const [period] = await db
    .select()
    .from(cyclePeriods)
    .where(and(eq(cyclePeriods.id, periodId), eq(cyclePeriods.panelId, panelId)))
    .limit(1)
  if (!period) return { ok: false, error: 'not_found' }
  if (endedOn < period.startedOn) return { ok: false, error: 'bad_date' }

  const [row] = await db
    .update(cyclePeriods)
    .set({ endedOn })
    .where(eq(cyclePeriods.id, periodId))
    .returning()

  return { ok: true, period: toPeriod(row) }
}

/**
 * The whole cycle, as both of them see it — identically. One shared record;
 * what differs is the screen, not the data.
 *
 * Returns null for anyone who is not in the panel: a stranger learns nothing,
 * not even that the panel exists.
 */
export async function listCycle(
  db: Db,
  { panelId, userId }: { panelId: string; userId: string },
): Promise<Cycle | null> {
  const access = await getPanelAccess(db, panelId, userId)
  if (!access) return null
  if (access.sections.cycle !== 'live') return { ...NOTHING }

  const rows = await db
    .select()
    .from(cyclePeriods)
    .where(eq(cyclePeriods.panelId, panelId))
    .orderBy(desc(cyclePeriods.startedOn))

  const threads = await notesFor(
    db,
    rows.map((r: any) => r.id),
  )

  const periods = rows.map((row: any) => toPeriod(row, threads.get(row.id) ?? []))
  const open = periods.filter((p: CyclePeriod) => p.endedOn === null)

  return {
    visible: true,
    current: open[0] ?? null,
    past: periods.filter((p: CyclePeriod) => p.endedOn !== null),
  }
}

/**
 * A line in the thread.
 *
 * She writes notes; he replies. That is one function and one table, because who
 * wrote a line is what makes it a note or a reply — but **he cannot start the
 * thread.** A reply needs something to reply to, and the alternative is him
 * opening a conversation about her period she never invited.
 *
 * Writing needs a subscription, like every other write in the product.
 */
export async function writeCycleNote(
  db: Db,
  {
    panelId,
    periodId,
    userId,
    body,
  }: { panelId: string; periodId: string; userId: string; body: string },
): Promise<{ ok: true; note: CycleNote } | Fail> {
  const write = await canWrite(db, panelId, userId)
  if (!write.allowed) return { ok: false, error: write.reason }

  const trimmed = (body ?? '').trim()
  if (!trimmed) return { ok: false, error: 'empty' }

  const [member] = await db
    .select({ gender: panelMembers.gender })
    .from(panelMembers)
    .where(and(eq(panelMembers.panelId, panelId), eq(panelMembers.userId, userId)))
    .limit(1)
  if (!member) return { ok: false, error: 'not_member' }

  const [period] = await db
    .select()
    .from(cyclePeriods)
    .where(and(eq(cyclePeriods.id, periodId), eq(cyclePeriods.panelId, panelId)))
    .limit(1)
  if (!period) return { ok: false, error: 'not_found' }

  if (member.gender !== 'female') {
    const [first] = await db
      .select({ id: cycleNotes.id })
      .from(cycleNotes)
      .where(and(eq(cycleNotes.periodId, periodId), isNull(cycleNotes.deletedAt)))
      .limit(1)
    if (!first) return { ok: false, error: 'nothing_to_reply_to' }
  }

  const [row] = await db
    .insert(cycleNotes)
    .values({ periodId, panelId, authorUserId: userId, body: trimmed })
    .returning()

  return {
    ok: true,
    note: {
      id: row.id,
      authorUserId: row.authorUserId,
      body: row.body,
      deleted: false,
      createdAt: row.createdAt,
    },
  }
}

/**
 * Your own words only — the same rule the journal has, on both sides. She
 * deletes her notes, he deletes his replies, and neither can touch the other's.
 * He can never delete her note or her thread.
 *
 * The row stays and the body goes, so her partner sees that something was
 * removed rather than finding a silent hole.
 *
 * Not-yours is the answer for a stranger too: a wrong id and someone else's id
 * must be indistinguishable, or this route becomes a way to ask whether a note
 * exists.
 */
export async function deleteCycleNote(
  db: Db,
  { noteId, userId }: { noteId: string; userId: string },
): Promise<{ ok: true } | Fail> {
  const [note] = await db.select().from(cycleNotes).where(eq(cycleNotes.id, noteId)).limit(1)
  if (!note || note.authorUserId !== userId) return { ok: false, error: 'not_yours' }

  await db
    .update(cycleNotes)
    .set({ body: null, deletedAt: new Date() })
    .where(eq(cycleNotes.id, noteId))

  return { ok: true }
}

/** One query for every thread, rather than one per period. */
async function notesFor(db: Db, periodIds: string[]): Promise<Map<string, CycleNote[]>> {
  const out = new Map<string, CycleNote[]>()
  if (periodIds.length === 0) return out

  const rows = await db
    .select()
    .from(cycleNotes)
    .where(inArray(cycleNotes.periodId, periodIds))
    .orderBy(asc(cycleNotes.createdAt), asc(cycleNotes.id))

  for (const row of rows) {
    const deleted = row.deletedAt !== null
    const list = out.get(row.periodId) ?? []
    list.push({
      id: row.id,
      authorUserId: row.authorUserId,
      // A deleted note keeps its place and loses its words. This layer is what
      // guarantees the body is gone, so nothing above has to remember the rule.
      body: deleted ? null : row.body,
      deleted,
      createdAt: row.createdAt,
    })
    out.set(row.periodId, list)
  }

  return out
}
