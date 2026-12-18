import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { requireUser } from '@/lib/api-auth'
import { createInvite } from '@/lib/panel-service'

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser()
  if ('response' in auth) return auth.response

  const { id } = await params
  const result = await createInvite(getDb(), id, auth.user.id)
  if ('error' in result) return NextResponse.json({ ok: false, ...result }, { status: 400 })
  return NextResponse.json({ ok: true, token: result.token })
}
