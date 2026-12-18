import { randomInt } from 'node:crypto'
import { and, desc, eq, gt } from 'drizzle-orm'
import { subscriptions, prizeTokens } from '@/db/schema'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Db = any

const DAY_MS = 24 * 60 * 60 * 1000
const MONTH_DAYS = 30
const TOKEN_TTL_DAYS = 90

export type PlanId = '1mo' | '3mo'

/** Prices are per person, in whole toman. Never floats. */
export const PLANS: Record<PlanId, { months: number; toman: number }> = {
  '1mo': { months: 1, toman: 100_000 },
  '3mo': { months: 3, toman: 250_000 },
}

export function isPlanId(value: unknown): value is PlanId {
  return value === '1mo' || value === '3mo'
}

export async function getEntitlement(db: Db, userId: string) {
  const [row] = await db
    .select()
    .from(subscriptions)
    .where(and(eq(subscriptions.userId, userId), gt(subscriptions.expiresAt, new Date())))
    .orderBy(desc(subscriptions.expiresAt))
    .limit(1)

  return {
    active: Boolean(row),
    expiresAt: (row?.expiresAt as Date | undefined) ?? null,
  }
}

/**
 * Grants months of subscription. Stacks from the later of now and the current
 * expiry, so buying early never burns the time already paid for.
 */
export async function grantSubscription(
  db: Db,
  userId: string,
  months: number,
  source: 'paid' | 'token',
  ref: { paymentId?: string; tokenId?: string } = {},
) {
  const current = await getEntitlement(db, userId)
  const now = new Date()
  const startsAt = current.expiresAt && current.expiresAt > now ? current.expiresAt : now
  const expiresAt = new Date(startsAt.getTime() + months * MONTH_DAYS * DAY_MS)

  await db.insert(subscriptions).values({
    userId,
    months,
    startsAt,
    expiresAt,
    source,
    paymentId: ref.paymentId ?? null,
    tokenId: ref.tokenId ?? null,
  })

  return { expiresAt }
}

/**
 * Pushes a live subscription out by `days`. Called when a panel resumes from
 * complicated — charging someone for a week they were locked out of would be
 * indefensible.
 */
export async function extendForHold(db: Db, userId: string, days: number) {
  if (days <= 0) return
  const [row] = await db
    .select()
    .from(subscriptions)
    .where(and(eq(subscriptions.userId, userId), gt(subscriptions.expiresAt, new Date())))
    .orderBy(desc(subscriptions.expiresAt))
    .limit(1)
  if (!row) return

  await db
    .update(subscriptions)
    .set({ expiresAt: new Date(row.expiresAt.getTime() + days * DAY_MS) })
    .where(eq(subscriptions.id, row.id))
}

// ── prize tokens ──────────────────────────────────────────────────────────

// No O/0/I/1 — these get read off a phone screen and typed by hand.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function generateTokenCode(length = 10): string {
  let out = ''
  for (let i = 0; i < length; i++) out += ALPHABET[randomInt(0, ALPHABET.length)]
  return out
}

export async function issueToken(
  db: Db,
  userId: string,
  months: number,
  source: 'prize_bucket' | 'prize_bouquet',
) {
  const code = generateTokenCode()
  await db.insert(prizeTokens).values({
    code,
    months,
    source,
    issuedToUserId: userId,
    expiresAt: new Date(Date.now() + TOKEN_TTL_DAYS * DAY_MS),
  })
  return { code }
}

export async function redeemToken(db: Db, userId: string, code: string) {
  const [token] = await db
    .select()
    .from(prizeTokens)
    .where(eq(prizeTokens.code, code.trim().toUpperCase()))
    .limit(1)

  if (!token) return { ok: false as const, error: 'invalid' as const }
  if (token.redeemedAt) return { ok: false as const, error: 'already_used' as const }
  if (token.expiresAt.getTime() <= Date.now()) {
    return { ok: false as const, error: 'expired' as const }
  }
  // Tokens are issued to a person. Without this, a leaked code is a free
  // subscription for whoever sees it first.
  if (token.issuedToUserId !== userId) return { ok: false as const, error: 'not_yours' as const }

  await db
    .update(prizeTokens)
    .set({ redeemedAt: new Date(), redeemedByUserId: userId })
    .where(eq(prizeTokens.id, token.id))

  await grantSubscription(db, userId, token.months, 'token', { tokenId: token.id })

  return { ok: true as const, months: token.months as number }
}
