import { randomBytes } from 'node:crypto'
import { and, desc, eq, inArray, isNull, lte, ne } from 'drizzle-orm'
import { panels, panelMembers, invites } from '@/db/schema'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Db = any

export type Gender = 'female' | 'male'

const DAY_MS = 24 * 60 * 60 * 1000
const INVITE_TTL_MS = 7 * DAY_MS

export const HOLD_DAYS = 7
export const HOLD_COOLDOWN_DAYS = 30
export const ARCHIVE_CAP = 3

// ── panels ────────────────────────────────────────────────────────────────

export async function createPanel(db: Db, userId: string, gender: Gender, name?: string) {
  const [panel] = await db.insert(panels).values({ name: name ?? null }).returning()
  await db.insert(panelMembers).values({ panelId: panel.id, userId, role: 'a', gender })
  return { id: panel.id as string }
}

export async function listPanels(db: Db, userId: string) {
  const memberships = await db
    .select({ panelId: panelMembers.panelId })
    .from(panelMembers)
    .where(and(eq(panelMembers.userId, userId), isNull(panelMembers.deletedAt)))

  const ids = memberships.map((m: { panelId: string }) => m.panelId)
  if (ids.length === 0) return []

  return db
    .select()
    .from(panels)
    .where(and(inArray(panels.id, ids), ne(panels.status, 'archived')))
    .orderBy(desc(panels.createdAt))
}

export async function getPanel(db: Db, panelId: string, userId: string) {
  const membership = await memberOf(db, panelId, userId)
  if (!membership) return null

  const [panel] = await db.select().from(panels).where(eq(panels.id, panelId)).limit(1)
  if (!panel) return null

  const members = await db.select().from(panelMembers).where(eq(panelMembers.panelId, panelId))
  return { ...panel, members }
}

async function memberOf(db: Db, panelId: string, userId: string) {
  const [row] = await db
    .select()
    .from(panelMembers)
    .where(and(eq(panelMembers.panelId, panelId), eq(panelMembers.userId, userId)))
    .limit(1)
  return row ?? null
}

async function memberCount(db: Db, panelId: string): Promise<number> {
  const rows = await db.select().from(panelMembers).where(eq(panelMembers.panelId, panelId))
  return rows.length
}

// ── invites ───────────────────────────────────────────────────────────────

export async function createInvite(db: Db, panelId: string, userId: string) {
  if (!(await memberOf(db, panelId, userId))) return { error: 'not_member' as const }

  const [panel] = await db.select().from(panels).where(eq(panels.id, panelId)).limit(1)
  if (!panel || panel.status !== 'active') return { error: 'not_active' as const }
  if ((await memberCount(db, panelId)) >= 2) return { error: 'panel_full' as const }

  const token = randomBytes(24).toString('base64url')
  await db.insert(invites).values({
    panelId,
    token,
    createdBy: userId,
    expiresAt: new Date(Date.now() + INVITE_TTL_MS),
  })
  return { token }
}

export async function acceptInvite(db: Db, token: string, userId: string, gender: Gender) {
  const [invite] = await db.select().from(invites).where(eq(invites.token, token)).limit(1)
  if (!invite) return { ok: false as const, error: 'invalid_token' as const }
  if (invite.usedAt) return { ok: false as const, error: 'already_used' as const }
  if (invite.expiresAt.getTime() <= Date.now()) {
    return { ok: false as const, error: 'expired' as const }
  }
  if (await memberOf(db, invite.panelId, userId)) {
    return { ok: false as const, error: 'already_member' as const }
  }
  if ((await memberCount(db, invite.panelId)) >= 2) {
    return { ok: false as const, error: 'panel_full' as const }
  }

  await db
    .insert(panelMembers)
    .values({ panelId: invite.panelId, userId, role: 'b', gender })
  await db.update(invites).set({ usedAt: new Date() }).where(eq(invites.id, invite.id))

  return { ok: true as const, panelId: invite.panelId as string }
}

// ── complicated: the mutual hold ──────────────────────────────────────────

export async function requestHold(db: Db, panelId: string, userId: string) {
  const membership = await memberOf(db, panelId, userId)
  if (!membership) return { ok: false as const, error: 'not_member' as const }

  const [panel] = await db.select().from(panels).where(eq(panels.id, panelId)).limit(1)
  if (!panel || panel.status !== 'active') {
    return { ok: false as const, error: 'not_active' as const }
  }
  if ((await memberCount(db, panelId)) < 2) {
    return { ok: false as const, error: 'needs_two_members' as const }
  }
  if (panel.lastHoldAt && Date.now() - panel.lastHoldAt.getTime() < HOLD_COOLDOWN_DAYS * DAY_MS) {
    return { ok: false as const, error: 'cooldown' as const }
  }

  const now = new Date()
  await db
    .update(panelMembers)
    .set({ holdRequestedAt: now })
    .where(eq(panelMembers.id, membership.id))

  const after = await db.select().from(panelMembers).where(eq(panelMembers.panelId, panelId))
  const bothAsked = after.every((m: { holdRequestedAt: Date | null }) => m.holdRequestedAt)
  if (!bothAsked) return { ok: true as const, status: 'waiting' as const }

  await db
    .update(panels)
    .set({
      status: 'complicated',
      holdStartedAt: now,
      holdEndsAt: new Date(now.getTime() + HOLD_DAYS * DAY_MS),
      lastHoldAt: now,
    })
    .where(eq(panels.id, panelId))

  return { ok: true as const, status: 'complicated' as const }
}

async function clearHold(db: Db, panelId: string, startedAt: Date | null, now: Date) {
  await db
    .update(panels)
    .set({ status: 'active', holdStartedAt: null, holdEndsAt: null })
    .where(eq(panels.id, panelId))
  await db
    .update(panelMembers)
    .set({ holdRequestedAt: null })
    .where(eq(panelMembers.panelId, panelId))

  if (!startedAt) return 0
  return Math.floor((now.getTime() - startedAt.getTime()) / DAY_MS)
}

export async function resumePanel(db: Db, panelId: string, userId: string) {
  if (!(await memberOf(db, panelId, userId))) {
    return { ok: false as const, error: 'not_member' as const }
  }

  const [panel] = await db.select().from(panels).where(eq(panels.id, panelId)).limit(1)
  if (!panel || panel.status !== 'complicated') {
    return { ok: false as const, error: 'not_complicated' as const }
  }

  const daysHeld = await clearHold(db, panelId, panel.holdStartedAt, new Date())
  return { ok: true as const, daysHeld }
}

/** Auto-resumes panels past their hold. `now` is injectable so it is testable. */
export async function expireHolds(db: Db, now: Date = new Date()): Promise<number> {
  const due = await db
    .select()
    .from(panels)
    .where(and(eq(panels.status, 'complicated'), lte(panels.holdEndsAt, now)))

  for (const panel of due) {
    await clearHold(db, panel.id, panel.holdStartedAt, now)
  }
  return due.length
}

// ── cut and archive ───────────────────────────────────────────────────────

export async function listArchives(db: Db, userId: string) {
  const memberships = await db
    .select({ panelId: panelMembers.panelId })
    .from(panelMembers)
    .where(and(eq(panelMembers.userId, userId), isNull(panelMembers.deletedAt)))

  const ids = memberships.map((m: { panelId: string }) => m.panelId)
  if (ids.length === 0) return []

  return db
    .select()
    .from(panels)
    .where(and(inArray(panels.id, ids), eq(panels.status, 'archived')))
    .orderBy(desc(panels.archivedAt))
}

export async function cutPanel(
  db: Db,
  panelId: string,
  userId: string,
  opts: { deleteArchiveId?: string } = {},
) {
  if (!(await memberOf(db, panelId, userId))) {
    return { ok: false as const, error: 'not_member' as const }
  }

  const [panel] = await db.select().from(panels).where(eq(panels.id, panelId)).limit(1)
  if (!panel) return { ok: false as const, error: 'not_member' as const }
  if (panel.status === 'archived') {
    return { ok: false as const, error: 'already_archived' as const }
  }

  // The cutter must be under the cap. Their partner never is — leaving a
  // relationship cannot depend on someone else's storage.
  const archives = await listArchives(db, userId)
  if (archives.length >= ARCHIVE_CAP) {
    if (!opts.deleteArchiveId) {
      return { ok: false as const, error: 'archive_full' as const, archives }
    }
    await deleteArchive(db, opts.deleteArchiveId, userId)
  }

  await db
    .update(panels)
    .set({ status: 'archived', archivedAt: new Date(), holdStartedAt: null, holdEndsAt: null })
    .where(eq(panels.id, panelId))
  await db
    .update(panelMembers)
    .set({ holdRequestedAt: null })
    .where(eq(panelMembers.panelId, panelId))

  return { ok: true as const }
}

export async function deleteArchive(db: Db, panelId: string, userId: string) {
  const membership = await memberOf(db, panelId, userId)
  if (!membership) return { ok: false as const, error: 'not_member' as const }

  const [panel] = await db.select().from(panels).where(eq(panels.id, panelId)).limit(1)
  if (!panel || panel.status !== 'archived') {
    return { ok: false as const, error: 'not_archived' as const }
  }

  await db
    .update(panelMembers)
    .set({ deletedAt: new Date() })
    .where(eq(panelMembers.id, membership.id))

  const remaining = await db
    .select()
    .from(panelMembers)
    .where(and(eq(panelMembers.panelId, panelId), isNull(panelMembers.deletedAt)))

  if (remaining.length > 0) return { ok: true as const, purged: false }

  // Everyone let go. Real delete — rows and cascades, not a flag.
  await db.delete(panels).where(eq(panels.id, panelId))
  return { ok: true as const, purged: true }
}
