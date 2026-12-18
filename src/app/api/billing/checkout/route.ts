import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { getDb } from '@/db'
import { payments } from '@/db/schema'
import { requireUser } from '@/lib/api-auth'
import { PLANS, isPlanId, redeemToken } from '@/lib/billing-service'
import { getGateway } from '@/lib/zarinpal'
import { isMethodEnabled } from '@/lib/payment-methods'

export async function POST(req: Request) {
  const auth = await requireUser()
  if ('response' in auth) return auth.response

  const db = getDb()
  const { plan, code } = await req.json().catch(() => ({}))

  // A 100%-off prize token goes through the same screen as a purchase and
  // never touches the gateway.
  if (typeof code === 'string' && code.trim()) {
    const result = await redeemToken(db, auth.user.id, code)
    return NextResponse.json(result, { status: result.ok ? 200 : 400 })
  }

  if (!isPlanId(plan)) {
    return NextResponse.json({ ok: false, error: 'invalid_plan' }, { status: 400 })
  }
  if (!isMethodEnabled('zarinpal')) {
    return NextResponse.json({ ok: false, error: 'billing_disabled' }, { status: 400 })
  }

  const { toman } = PLANS[plan]
  const [payment] = await db
    .insert(payments)
    .values({ userId: auth.user.id, plan, amountToman: toman, method: 'zarinpal' })
    .returning()

  const origin = new URL(req.url).origin
  const { authority, url } = await getGateway().request(
    toman,
    `RelStatus — ${plan}`,
    `${origin}/api/billing/callback`,
  )

  await db.update(payments).set({ authority }).where(eq(payments.id, payment.id))
  return NextResponse.json({ ok: true, url })
}
