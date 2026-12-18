import { and, asc, eq, gte, lt } from 'drizzle-orm'
import { events, panelMembers, users } from '@/db/schema'
import { canAccessPanel, canWrite } from '@/lib/access'
import { jalaliMonthRange, toJalali, jalaliMonthLength } from '@/lib/jalali'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Db = any

export type CalendarEvent = {
  id: string
  createdByUserId: string
  title: string
  at: Date
  kind: 'plan' | 'anniversary'
  remindMinutesBefore: number | null
}

export type Birthday = {
  userId: string
  nickname: string | null
  /** Which day of the requested Jalali month it falls on. */
  jd: number
  /** How old they turn that day. */
  turning: number
}

type Fail = { ok: false; error: string }

function toEvent(row: any): CalendarEvent {
  return {
    id: row.id,
    createdByUserId: row.createdByUserId,
    title: row.title,
    at: row.at,
    kind: row.kind,
    remindMinutesBefore: row.remindMinutesBefore,
  }
}

export async function createEvent(
  db: Db,
  {
    panelId,
    userId,
    title,
    at,
    kind = 'plan',
    remindMinutesBefore,
  }: {
    panelId: string
    userId: string
    title: string
    at: Date
    kind?: 'plan' | 'anniversary'
    remindMinutesBefore?: number | null
  },
): Promise<{ ok: true; event: CalendarEvent } | Fail> {
  const write = await canWrite(db, panelId, userId)
  if (!write.allowed) return { ok: false, error: write.reason }

  const trimmed = title.trim()
  if (!trimmed) return { ok: false, error: 'empty' }

  const [row] = await db
    .insert(events)
    .values({
      panelId,
      createdByUserId: userId,
      title: trimmed,
      at,
      kind,
      remindMinutesBefore: remindMinutesBefore ?? null,
    })
    .returning()

  return { ok: true, event: toEvent(row) }
}

/**
 * One Jalali month of plans, in the order they happen.
 *
 * The month is converted to a UTC range at the boundary — never
 * `WHERE EXTRACT(MONTH ...)`, which cannot use the index and would be
 * Gregorian months anyway.
 */
export async function listMonth(
  db: Db,
  { panelId, userId, jy, jm }: { panelId: string; userId: string; jy: number; jm: number },
): Promise<{ events: CalendarEvent[]; birthdays: Birthday[] }> {
  const access = await canAccessPanel(db, panelId, userId)
  if (!access.allowed) throw new Error(access.reason)

  const { start, end } = jalaliMonthRange(jy, jm)
  const rows = await db
    .select()
    .from(events)
    .where(and(eq(events.panelId, panelId), gte(events.at, start), lt(events.at, end)))
    .orderBy(asc(events.at))

  return { events: rows.map(toEvent), birthdays: await birthdaysIn(db, panelId, jy, jm) }
}

/**
 * Birthdays are derived, never stored.
 *
 * A birthday is a fact about a person that repeats forever. As rows it would
 * need one per year per panel, and it would go stale the moment someone left.
 */
async function birthdaysIn(db: Db, panelId: string, jy: number, jm: number): Promise<Birthday[]> {
  const members = await db
    .select({ userId: users.id, nickname: users.nickname, birthDate: users.birthDate })
    .from(panelMembers)
    .innerJoin(users, eq(users.id, panelMembers.userId))
    .where(eq(panelMembers.panelId, panelId))

  const out: Birthday[] = []
  for (const m of members) {
    if (!m.birthDate) continue

    // `date` columns come back as 'YYYY-MM-DD'. Read at Tehran noon so the
    // conversion can never land on the day before.
    const born = toJalali(new Date(`${m.birthDate}T12:00:00+03:30`))
    if (born.jm !== jm) continue

    // Someone born on Esfand 30 has no birthday at all in a common year.
    // Clamping to the 29th is the only humane answer.
    const jd = Math.min(born.jd, jalaliMonthLength(jy, jm))

    out.push({ userId: m.userId, nickname: m.nickname ?? null, jd, turning: jy - born.jy })
  }

  return out.sort((a, b) => a.jd - b.jd)
}

/**
 * Either partner may delete any event, and it is a real delete.
 *
 * This is deliberately unlike the journal: an entry is someone's words, an
 * event is a plan you both have. A cancelled plan leaving a grey stub in the
 * calendar would be clutter, not history.
 */
export async function deleteEvent(
  db: Db,
  { eventId, userId }: { eventId: string; userId: string },
): Promise<{ ok: true } | Fail> {
  const [row] = await db.select().from(events).where(eq(events.id, eventId)).limit(1)
  if (!row) return { ok: false, error: 'not_found' }

  const access = await canAccessPanel(db, row.panelId, userId)
  if (!access.allowed) return { ok: false, error: access.reason }

  await db.delete(events).where(eq(events.id, eventId))
  return { ok: true }
}
