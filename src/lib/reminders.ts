import { and, eq, isNull, isNotNull, lte, gt, sql } from 'drizzle-orm'
import { events, panelMembers, users } from '@/db/schema'
import { notify } from '@/lib/notification-service'
import { getSmsSender } from '@/lib/sms'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Db = any

/**
 * SMS reminders need a **rented Kavenegar line** for `sms/send`, which this
 * project has not bought — verify/lookup covers OTP only. Until then this stays
 * false and the in-app notification is the whole delivery.
 *
 * That is a deliberate design, not a degraded one: a product with no SMS line
 * should still remind people inside the app.
 */
export function smsRemindersEnabled(): boolean {
  return process.env.SMS_REMINDERS === 'true'
}

/**
 * Events whose reminder window has opened and that have not been sent.
 *
 * An event already in the past is not due — nobody wants to be told about
 * dinner yesterday.
 */
export async function dueReminders(db: Db, now: Date) {
  return db
    .select()
    .from(events)
    .where(
      and(
        isNotNull(events.remindMinutesBefore),
        isNull(events.remindedAt),
        gt(events.at, now),
        lte(sql`${events.at} - make_interval(mins => ${events.remindMinutesBefore})`, now),
      ),
    )
}

/**
 * Send every due reminder, once.
 *
 * **Both partners get it** — Iliya's decision, and the point is that neither of
 * them forgets. That is why `texted` can be twice `notified`'s event count: one
 * message each.
 *
 * `remindedAt` is stamped in the same pass, so a cron that fires twice does not
 * send twice. That is the single most important behaviour in this file.
 */
export async function sendDueReminders(
  db: Db,
  now: Date,
): Promise<{ notified: number; texted: number }> {
  const due = await dueReminders(db, now)
  let notified = 0
  let texted = 0

  for (const event of due) {
    // Stamp first. A crash halfway through delivery costs one reminder; a
    // crash before stamping costs a duplicate every time the cron runs.
    await db.update(events).set({ remindedAt: now }).where(eq(events.id, event.id))

    const members = await db
      .select({ userId: users.id, phone: users.phone })
      .from(panelMembers)
      .innerJoin(users, eq(users.id, panelMembers.userId))
      .where(eq(panelMembers.panelId, event.panelId))

    for (const member of members) {
      await notify(db, {
        userId: member.userId,
        panelId: event.panelId,
        kind: 'event_soon',
        payload: event.title,
      })
      notified++

      if (smsRemindersEnabled()) {
        await getSmsSender().send(member.phone, event.title)
        texted++
      }
    }
  }

  return { notified, texted }
}
