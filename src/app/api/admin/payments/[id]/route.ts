import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { requireAdmin } from '@/lib/admin'
import { approvePayment, rejectPayment } from '@/lib/card-payment'

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin()
  if ('response' in auth) return auth.response

  const { id } = await params
  const { action, reason } = await req.json().catch(() => ({}))
  const db = getDb()

  const result =
    action === 'approve'
      ? await approvePayment(db, id, auth.user.id)
      : action === 'reject'
        ? await rejectPayment(db, id, auth.user.id, typeof reason === 'string' ? reason : '')
        : { ok: false as const, error: 'generic' as const }

  return NextResponse.json(result, { status: result.ok ? 200 : 400 })
}
