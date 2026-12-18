import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { requireUser } from '@/lib/api-auth'
import { acceptInvite } from '@/lib/panel-service'

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const auth = await requireUser()
  if ('response' in auth) return auth.response

  const { token } = await params
  const { gender } = await req.json().catch(() => ({}))
  if (gender !== 'female' && gender !== 'male') {
    return NextResponse.json({ ok: false, error: 'invalid_gender' }, { status: 400 })
  }

  const result = await acceptInvite(getDb(), token, auth.user.id, gender)
  return NextResponse.json(result, { status: result.ok ? 200 : 400 })
}
