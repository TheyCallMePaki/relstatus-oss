import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { requireUser } from '@/lib/api-auth'
import { writeCycleNote } from '@/lib/cycle-service'

/**
 * A line in the thread — her note, or his reply.
 *
 * `cycle-service` is where the difference is enforced: he cannot start a
 * thread, because a reply needs something to reply to.
 */
export async function POST(req: Request) {
  const auth = await requireUser()
  if ('response' in auth) return auth.response

  const { panelId, periodId, body } = await req.json().catch(() => ({}))
  if (!panelId || !periodId || typeof body !== 'string') {
    return NextResponse.json({ ok: false, error: 'empty' }, { status: 400 })
  }

  const result = await writeCycleNote(getDb(), {
    panelId,
    periodId,
    userId: auth.user.id,
    body,
  })
  return NextResponse.json(result, { status: result.ok ? 200 : 403 })
}
