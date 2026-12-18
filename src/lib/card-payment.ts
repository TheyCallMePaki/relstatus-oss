import { and, asc, eq } from 'drizzle-orm'
import { payments, users } from '@/db/schema'
import { PLANS, isPlanId, grantSubscription } from '@/lib/billing-service'
import { isMethodEnabled } from '@/lib/payment-methods'
import { toLatinDigits } from '@/lib/digits'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Db = any

/**
 * How someone proves they paid is Iliya's call in the final phase before
 * launch — a typed reference number, a screenshot, or both. Everything else
 * here is settled, so the decision flips this one constant and adds the field
 * to one form. Do not guess it earlier.
 */
export const PROOF_REFERENCE_REQUIRED = false

export type PendingPayment = {
  id: string
  userId: string
  nickname: string | null
  phone: string
  plan: string
  amountToman: number
  proofReference: string | null
  createdAt: Date
}

export type SubmitError =
  | 'invalid_plan'
  | 'method_disabled'
  | 'pending_exists'
  | 'duplicate_reference'
  | 'reference_required'

export async function submitCardTransfer(
  db: Db,
  userId: string,
  plan: unknown,
  proof: { reference?: string } = {},
): Promise<{ ok: true; paymentId: string } | { ok: false; error: SubmitError }> {
  if (!isMethodEnabled('card_to_card')) return { ok: false, error: 'method_disabled' }
  if (!isPlanId(plan)) return { ok: false, error: 'invalid_plan' }

  // People type reference numbers off a banking app, often with Persian digits.
  const reference = proof.reference ? toLatinDigits(proof.reference).trim() : ''
  if (!reference && PROOF_REFERENCE_REQUIRED) return { ok: false, error: 'reference_required' }

  // One open submission at a time, or the queue fills with the same person
  // hoping one of them gets through.
  const [open] = await db
    .select()
    .from(payments)
    .where(and(eq(payments.userId, userId), eq(payments.status, 'pending')))
    .limit(1)
  if (open) return { ok: false, error: 'pending_exists' }

  // One transfer, one subscription. Without this, one screenshot buys the whole
  // city a subscription.
  if (reference) {
    const [claimed] = await db
      .select()
      .from(payments)
      .where(eq(payments.proofReference, reference))
      .limit(1)
    if (claimed) return { ok: false, error: 'duplicate_reference' }
  }

  const [row] = await db
    .insert(payments)
    .values({
      userId,
      plan,
      amountToman: PLANS[plan].toman,
      method: 'card_to_card',
      proofReference: reference || null,
    })
    .returning()

  return { ok: true, paymentId: row.id as string }
}

export async function listPendingPayments(db: Db): Promise<PendingPayment[]> {
  return db
    .select({
      id: payments.id,
      userId: payments.userId,
      nickname: users.nickname,
      phone: users.phone,
      plan: payments.plan,
      amountToman: payments.amountToman,
      proofReference: payments.proofReference,
      createdAt: payments.createdAt,
    })
    .from(payments)
    .innerJoin(users, eq(users.id, payments.userId))
    .where(eq(payments.status, 'pending'))
    .orderBy(asc(payments.createdAt))
}

export async function approvePayment(
  db: Db,
  paymentId: string,
  adminId: string,
): Promise<
  { ok: true; months: number; expiresAt: Date } | { ok: false; error: 'not_found' | 'not_pending' }
> {
  const [payment] = await db.select().from(payments).where(eq(payments.id, paymentId)).limit(1)
  if (!payment) return { ok: false, error: 'not_found' }
  if (payment.status !== 'pending') return { ok: false, error: 'not_pending' }

  await db
    .update(payments)
    .set({ status: 'paid', reviewedByUserId: adminId, reviewedAt: new Date() })
    .where(eq(payments.id, paymentId))

  // Deliberately the same call the gateway callback makes, so both kinds of
  // subscription are one row shape and stack identically.
  const plan: string = payment.plan
  const months = isPlanId(plan) ? PLANS[plan].months : 1
  const { expiresAt } = await grantSubscription(db, payment.userId, months, 'paid', {
    paymentId: payment.id,
  })

  return { ok: true, months, expiresAt }
}

export async function rejectPayment(
  db: Db,
  paymentId: string,
  adminId: string,
  reason: string,
): Promise<{ ok: true } | { ok: false; error: 'not_found' | 'not_pending' | 'reason_required' }> {
  const trimmed = (reason ?? '').trim()
  // The user reads this. A rejection with no reason is a dead end.
  if (!trimmed) return { ok: false, error: 'reason_required' }

  const [payment] = await db.select().from(payments).where(eq(payments.id, paymentId)).limit(1)
  if (!payment) return { ok: false, error: 'not_found' }
  if (payment.status !== 'pending') return { ok: false, error: 'not_pending' }

  await db
    .update(payments)
    .set({
      status: 'rejected',
      reviewedByUserId: adminId,
      reviewedAt: new Date(),
      rejectionReason: trimmed,
    })
    .where(eq(payments.id, paymentId))

  return { ok: true }
}
