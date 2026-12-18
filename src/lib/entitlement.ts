import { and, eq } from 'drizzle-orm'
import { panels, panelMembers } from '@/db/schema'
import { getEntitlement } from '@/lib/billing-service'
import { paymentsLive } from '@/lib/payment-methods'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Db = any

export type Section =
  | 'journal'
  | 'photos'
  | 'cycle'
  | 'dateIdeas'
  | 'calendar'
  | 'avatars'
  | 'birthdays'

export const SECTIONS: Section[] = [
  'journal',
  'photos',
  'cycle',
  'dateIdeas',
  'calendar',
  'avatars',
  'birthdays',
]

/**
 * `blurred` means the section renders with counts and shapes and no content.
 * `grey` means it does not preview at all — the cycle is the most private
 * surface in the product and does not get a taste.
 */
export type SectionState = 'live' | 'blurred' | 'grey'

/** Out of 1,100. This is our content, not the couple's, so a taste risks nothing. */
export const FREE_DATE_IDEAS = 5

/**
 * What someone with no subscription sees. Free forever: the avatar, calendar
 * *reading*, birthday reminders, and five date ideas. Nobody pays before they
 * have someone to share with, so the panel itself is never behind this.
 */
const UNENTITLED: Record<Section, SectionState> = {
  journal: 'blurred',
  photos: 'blurred',
  cycle: 'grey',
  dateIdeas: 'live',
  calendar: 'live',
  avatars: 'live',
  birthdays: 'live',
}

const ENTITLED: Record<Section, SectionState> = SECTIONS.reduce(
  (acc, section) => ({ ...acc, [section]: 'live' as SectionState }),
  {} as Record<Section, SectionState>,
)

export type PanelAccess = {
  entitled: boolean
  sections: Record<Section, SectionState>
  canWrite: boolean
  /** null means no limit. */
  dateIdeaLimit: number | null
}

/**
 * Returns null for anyone who is not in the panel — a stranger learns nothing,
 * not even that it exists.
 */
export async function getPanelAccess(
  db: Db,
  panelId: string,
  userId: string,
): Promise<PanelAccess | null> {
  const [membership] = await db
    .select()
    .from(panelMembers)
    .where(and(eq(panelMembers.panelId, panelId), eq(panelMembers.userId, userId)))
    .limit(1)
  if (!membership) return null

  const [panel] = await db.select().from(panels).where(eq(panels.id, panelId)).limit(1)
  if (!panel) return null

  // The free tier only bites once someone can actually pay. Before that,
  // charging for a product with no checkout would be a bug.
  const entitled = paymentsLive() ? (await getEntitlement(db, userId)).active : true

  const writableState = panel.status === 'active'

  return {
    entitled,
    sections: entitled ? ENTITLED : UNENTITLED,
    canWrite: entitled && writableState,
    dateIdeaLimit: entitled ? null : FREE_DATE_IDEAS,
  }
}
