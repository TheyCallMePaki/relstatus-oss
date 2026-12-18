import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getDb } from '@/db'
import { completeProfile } from '@/lib/auth-service'
import { SESSION_COOKIE, getSessionUser } from '@/lib/session'

export async function POST(req: Request) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  if (!token) return NextResponse.json({ ok: false, error: 'unauthenticated' }, { status: 401 })

  const db = getDb()
  const me = await getSessionUser(db, token)
  if (!me) return NextResponse.json({ ok: false, error: 'unauthenticated' }, { status: 401 })

  const { nickname, gender } = await req.json().catch(() => ({ nickname: '', gender: '' }))
  const result = await completeProfile(db, me.id, String(nickname ?? ''), gender)
  if (!result.ok) return NextResponse.json(result, { status: 400 })
  return NextResponse.json(result)
}
