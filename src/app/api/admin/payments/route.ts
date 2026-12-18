import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { requireAdmin } from '@/lib/admin'
import { listPendingPayments } from '@/lib/card-payment'

export async function GET() {
  const auth = await requireAdmin()
  if ('response' in auth) return auth.response
  return NextResponse.json({ ok: true, payments: await listPendingPayments(getDb()) })
}
