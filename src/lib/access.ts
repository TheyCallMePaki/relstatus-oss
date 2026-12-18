import { and, eq } from 'drizzle-orm'
import { panels, panelMembers } from '@/db/schema'
import { getEntitlement } from '@/lib/billing-service'
import { paymentsLive } from '@/lib/payment-methods'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Db = any

export type DenyReason = 'not_member' | 'no_subscription' | 'on_hold' | 'archived'

async function evaluate(db: Db, panelId: string, userId: string) {
  const [membership] = await db
    .select()
    .from(panelMembers)
    .where(and(eq(panelMembers.panelId, panelId), eq(panelMembers.userId, userId)))
    .limit(1)
  if (!membership) return { reason: 'not_member' as const, status: null }

  const [panel] = await db.select().from(panels).where(eq(panels.id, panelId)).limit(1)
  if (!panel) return { reason: 'not_member' as const, status: null }

  return { reason: null, status: panel.status as string }
}

/**
 * Can this user open the panel at all? Membership and nothing else — a lapsed
 * partner still opens the panel, they just get shapes instead of content.
 * Entitlement is a per-section question now; see `getPanelAccess`.
 */
export async function canAccessPanel(db: Db, panelId: string, userId: string) {
  const { reason } = await evaluate(db, panelId, userId)
  if (reason) return { allowed: false as const, reason }
  return { allowed: true as const }
}

/** Can this user add anything to the panel? */
export async function canWrite(db: Db, panelId: string, userId: string) {
  const { reason, status } = await evaluate(db, panelId, userId)
  if (reason) return { allowed: false as const, reason }
  if (status === 'archived') return { allowed: false as const, reason: 'archived' as const }
  if (status === 'complicated') return { allowed: false as const, reason: 'on_hold' as const }

  // Writing is what a subscription buys.
  if (paymentsLive()) {
    const entitlement = await getEntitlement(db, userId)
    if (!entitlement.active) return { allowed: false as const, reason: 'no_subscription' as const }
  }

  return { allowed: true as const }
}
