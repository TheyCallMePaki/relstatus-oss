import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { getDb } from '@/db'
import { payments } from '@/db/schema'
import { PLANS, isPlanId, grantSubscription } from '@/lib/billing-service'
import { getGateway } from '@/lib/zarinpal'

export async function GET(req: Request) {
  const url = new URL(req.url)
  const authority = url.searchParams.get('Authority')
  const status = url.searchParams.get('Status')

  if (!authority) return NextResponse.redirect(new URL('/subscription?error=missing', url.origin))

  const db = getDb()
  const [payment] = await db
    .select()
    .from(payments)
    .where(eq(payments.authority, authority))
    .limit(1)

  if (!payment) return NextResponse.redirect(new URL('/subscription?error=unknown', url.origin))

  if (status !== 'OK') {
    await db.update(payments).set({ status: 'cancelled' }).where(eq(payments.id, payment.id))
    return NextResponse.redirect(new URL('/subscription?error=cancelled', url.origin))
  }

  const verified = await getGateway().verify(authority, payment.amountToman)
  if (!verified.ok) {
    await db.update(payments).set({ status: 'failed' }).where(eq(payments.id, payment.id))
    return NextResponse.redirect(new URL('/subscription?error=failed', url.origin))
  }

  await db
    .update(payments)
    .set({ status: 'paid', refId: verified.refId ?? null })
    .where(eq(payments.id, payment.id))

  const months = isPlanId(payment.plan) ? PLANS[payment.plan].months : 1
  await grantSubscription(db, payment.userId, months, 'paid', { paymentId: payment.id })

  return NextResponse.redirect(new URL('/subscription?ok=1', url.origin))
}
