import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { requireUser } from '@/lib/api-auth'
import { submitCardTransfer } from '@/lib/card-payment'

export async function POST(req: Request) {
  const auth = await requireUser()
  if ('response' in auth) return auth.response

  const { plan, reference } = await req.json().catch(() => ({}))
  const result = await submitCardTransfer(getDb(), auth.user.id, plan, {
    reference: typeof reference === 'string' ? reference : undefined,
  })

  return NextResponse.json(result, { status: result.ok ? 200 : 400 })
}
