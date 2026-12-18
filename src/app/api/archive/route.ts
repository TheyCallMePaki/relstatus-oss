import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { requireUser } from '@/lib/api-auth'
import { listArchives } from '@/lib/panel-service'

export async function GET() {
  const auth = await requireUser()
  if ('response' in auth) return auth.response
  return NextResponse.json({ ok: true, archives: await listArchives(getDb(), auth.user.id) })
}
