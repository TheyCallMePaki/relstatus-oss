import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { requireUser } from '@/lib/api-auth'
import { listUnread, markAllRead } from '@/lib/notification-service'

/** Only ever your own — the user id comes from the session, never the request. */
export async function GET() {
  const auth = await requireUser()
  if ('response' in auth) return auth.response
  return NextResponse.json({ ok: true, notifications: await listUnread(getDb(), auth.user.id) })
}

export async function POST() {
  const auth = await requireUser()
  if ('response' in auth) return auth.response
  await markAllRead(getDb(), auth.user.id)
  return NextResponse.json({ ok: true })
}
