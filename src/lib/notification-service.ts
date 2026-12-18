import { and, desc, eq, isNull } from 'drizzle-orm'
import { notifications } from '@/db/schema'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Db = any

export type NotificationKind = 'event_soon' | 'partner_wrote' | 'subscription_expiring'

export type Notification = {
  id: string
  panelId: string | null
  kind: NotificationKind
  payload: string | null
  createdAt: Date
}

/**
 * Write one. Delivery is somebody else's job — a notification is a row first,
 * and whether it also becomes an SMS is decided in `reminders.ts`.
 */
export async function notify(
  db: Db,
  {
    userId,
    panelId,
    kind,
    payload,
  }: { userId: string; panelId?: string | null; kind: NotificationKind; payload?: string | null },
): Promise<Notification> {
  const [row] = await db
    .insert(notifications)
    .values({ userId, panelId: panelId ?? null, kind, payload: payload ?? null })
    .returning()

  return {
    id: row.id,
    panelId: row.panelId,
    kind: row.kind,
    payload: row.payload,
    createdAt: row.createdAt,
  }
}

/** Only this person's, only unread, newest first. */
export async function listUnread(db: Db, userId: string): Promise<Notification[]> {
  const rows = await db
    .select()
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)))
    .orderBy(desc(notifications.createdAt))

  return rows.map((row: any) => ({
    id: row.id,
    panelId: row.panelId,
    kind: row.kind,
    payload: row.payload,
    createdAt: row.createdAt,
  }))
}

/**
 * Mark everything read. Scoped to the caller — passing someone else's id
 * cannot clear their notifications, because the id is never taken from input.
 */
export async function markAllRead(db: Db, userId: string): Promise<void> {
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)))
}
