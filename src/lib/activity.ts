import { and, asc, desc, eq, gt, isNull, ne } from 'drizzle-orm'
import { avatars, events, journalEntries, panels, panelMembers, users } from '@/db/schema'
import { countEntries } from '@/lib/journal-service'
import { getPanelAccess } from '@/lib/entitlement'
import { timeTogether } from '@/lib/together'
import { EMPTY_AVATAR, type Avatar } from '@/lib/avatar'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Db = any

export type PanelSignals = {
  panelName: string | null
  partnerName: string | null
  /**
   * Names and counts only — never the thing itself. A locked-out partner sees
   * "Ali added 3 memories this week", never the memory. Curiosity converts
   * better than a blank wall does.
   *
   * Deleted entries are not counted: a marker is not a memory, and nobody
   * should be asked to pay to read something that is no longer there.
   */
  counts: { memories: number }
}

/**
 * What a locked-out partner is allowed to see. Returns null for anyone who is
 * not in the panel — a stranger learns nothing, not even that it exists.
 */
export async function getPanelSignals(
  db: Db,
  panelId: string,
  userId: string,
): Promise<PanelSignals | null> {
  const [membership] = await db
    .select()
    .from(panelMembers)
    .where(and(eq(panelMembers.panelId, panelId), eq(panelMembers.userId, userId)))
    .limit(1)
  if (!membership) return null

  const [panel] = await db.select().from(panels).where(eq(panels.id, panelId)).limit(1)
  if (!panel) return null

  const [partner] = await db
    .select({ nickname: users.nickname })
    .from(panelMembers)
    .innerJoin(users, eq(users.id, panelMembers.userId))
    .where(and(eq(panelMembers.panelId, panelId), ne(panelMembers.userId, userId)))
    .limit(1)

  return {
    panelName: (panel.name as string | null) ?? null,
    partnerName: (partner?.nickname as string | null) ?? null,
    counts: { memories: await countEntries(db, panelId) },
  }
}

export type DashboardPerson = {
  userId: string
  nickname: string | null
  avatar: Avatar
  /** Which one of these faces is yours. */
  isMe: boolean
}

export type Dashboard = {
  /** From when they started dating, or from the panel if nobody has said yet. */
  daysTogether: number
  nextPlan: { id: string; title: string; at: Date } | null
  /** Null unless the journal section is live for this member. */
  latestEntry: { id: string; authorUserId: string; body: string | null; createdAt: Date } | null
  memories: number
  people: DashboardPerson[]
}

/**
 * The panel in one screen.
 *
 * Adds no source of truth — every number here already exists somewhere else.
 * What it adds is one entitlement decision in the one place it is easy to get
 * wrong: **the latest journal entry.** Everything else on a dashboard is a
 * count or a date, and the free tier already shows those. The words are what a
 * subscription buys, so the entry is not read at all unless the journal section
 * is live. An unentitled member gets the count and nothing to render from.
 *
 * Returns null for anyone who is not in the panel.
 */
export async function getDashboard(
  db: Db,
  panelId: string,
  userId: string,
): Promise<Dashboard | null> {
  const access = await getPanelAccess(db, panelId, userId)
  if (!access) return null

  const [panel] = await db.select().from(panels).where(eq(panels.id, panelId)).limit(1)
  if (!panel) return null

  const now = new Date()
  const since: Date = panel.startedDatingAt ?? panel.createdAt

  const [next] = await db
    .select()
    .from(events)
    .where(and(eq(events.panelId, panelId), gt(events.at, now)))
    .orderBy(asc(events.at))
    .limit(1)

  // The soonest one, not the newest row: a plan made last week for tomorrow
  // beats one made today for next month.
  const latestEntry = access.sections.journal === 'live' ? await lastEntry(db, panelId) : null

  return {
    daysTogether: timeTogether(since, now).totalDays,
    nextPlan: next ? { id: next.id, title: next.title, at: next.at } : null,
    latestEntry,
    memories: await countEntries(db, panelId),
    people: await peopleIn(db, panelId, userId),
  }
}

async function lastEntry(db: Db, panelId: string) {
  const [row] = await db
    .select()
    .from(journalEntries)
    // A deleted entry is a marker, not a memory — the dashboard shows the last
    // thing somebody wrote, not the last hole they left.
    .where(and(eq(journalEntries.panelId, panelId), isNull(journalEntries.deletedAt)))
    .orderBy(desc(journalEntries.createdAt), desc(journalEntries.id))
    .limit(1)

  return row
    ? {
        id: row.id as string,
        authorUserId: row.authorUserId as string,
        body: (row.body as string | null) ?? null,
        createdAt: row.createdAt as Date,
      }
    : null
}

/** Both faces, mine first, because it is my screen. */
async function peopleIn(db: Db, panelId: string, userId: string): Promise<DashboardPerson[]> {
  const rows = await db
    .select({
      userId: users.id,
      nickname: users.nickname,
      hairShape: avatars.hairShape,
      hairColour: avatars.hairColour,
      outfit: avatars.outfit,
      accessory: avatars.accessory,
    })
    .from(panelMembers)
    .innerJoin(users, eq(users.id, panelMembers.userId))
    // Left join: an avatar nobody has opened the picker for is all-null, not a
    // missing person.
    .leftJoin(avatars, eq(avatars.userId, panelMembers.userId))
    .where(eq(panelMembers.panelId, panelId))

  return rows
    .map((row: any) => ({
      userId: row.userId as string,
      nickname: (row.nickname as string | null) ?? null,
      avatar: {
        ...EMPTY_AVATAR,
        hairShape: row.hairShape ?? null,
        hairColour: row.hairColour ?? null,
        outfit: row.outfit ?? null,
        accessory: row.accessory ?? null,
      },
      isMe: row.userId === userId,
    }))
    .sort((a: DashboardPerson, b: DashboardPerson) => Number(b.isMe) - Number(a.isMe))
}
