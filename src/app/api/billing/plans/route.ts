import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { requireUser } from '@/lib/api-auth'
import { PLANS, getEntitlement } from '@/lib/billing-service'
import { enabledMethods, paymentsLive } from '@/lib/payment-methods'

export async function GET() {
  const auth = await requireUser()
  if ('response' in auth) return auth.response

  return NextResponse.json({
    ok: true,
    plans: PLANS,
    paymentsLive: paymentsLive(),
    methods: enabledMethods(),
    entitlement: await getEntitlement(getDb(), auth.user.id),
  })
}
