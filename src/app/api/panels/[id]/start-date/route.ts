import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { getDb } from '@/db'
import { panels } from '@/db/schema'
import { requireUser } from '@/lib/api-auth'
import { canAccessPanel } from '@/lib/access'

/**
 * When they started dating.
 *
 * Membership is the only check — this is a fact about the relationship, and
 * either partner may set or correct it. It is not gated on a subscription:
 * the counter is the warmest thing on the panel screen and putting it behind
 * a paywall would be the wrong first impression entirely.
 */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser()
  if ('response' in auth) return auth.response

  const { id } = await params
  const access = await canAccessPanel(getDb(), id, auth.user.id)
  if (!access.allowed) {
    return NextResponse.json({ ok: false, error: 'not_member' }, { status: 404 })
  }

  const { startedDatingAt } = await req.json().catch(() => ({}))
  const at = startedDatingAt ? new Date(startedDatingAt) : null
  if (!at || Number.isNaN(at.getTime())) {
    return NextResponse.json({ ok: false, error: 'bad_request' }, { status: 400 })
  }
  if (at > new Date()) {
    return NextResponse.json({ ok: false, error: 'in_the_future' }, { status: 400 })
  }

  await getDb().update(panels).set({ startedDatingAt: at }).where(eq(panels.id, id))
  return NextResponse.json({ ok: true, startedDatingAt: at.toISOString() })
}
