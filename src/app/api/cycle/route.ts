import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { requireUser } from '@/lib/api-auth'
import { endPeriod, listCycle, logPeriod } from '@/lib/cycle-service'

/**
 * The cycle.
 *
 * Every rule lives in `cycle-service` — only she may log, an unentitled member
 * gets nothing at all, a stranger gets nothing and learns nothing. This is a
 * thin wrapper on purpose.
 */
export async function GET(req: Request) {
  const auth = await requireUser()
  if ('response' in auth) return auth.response

  const panelId = new URL(req.url).searchParams.get('panelId')
  if (!panelId) return NextResponse.json({ ok: false, error: 'missing_panel' }, { status: 400 })

  const cycle = await listCycle(getDb(), { panelId, userId: auth.user.id })
  // 404, not 403: a stranger does not learn that this panel exists.
  if (!cycle) return NextResponse.json({ ok: false, error: 'not_member' }, { status: 404 })

  return NextResponse.json({ ok: true, cycle })
}

export async function POST(req: Request) {
  const auth = await requireUser()
  if ('response' in auth) return auth.response

  const { panelId, startedOn } = await req.json().catch(() => ({}))
  if (!panelId || typeof startedOn !== 'string') {
    return NextResponse.json({ ok: false, error: 'bad_date' }, { status: 400 })
  }

  const result = await logPeriod(getDb(), { panelId, userId: auth.user.id, startedOn })
  if (!result.ok) return NextResponse.json(result, { status: 403 })

  return NextResponse.json(result)
}

export async function PATCH(req: Request) {
  const auth = await requireUser()
  if ('response' in auth) return auth.response

  const { panelId, periodId, endedOn } = await req.json().catch(() => ({}))
  if (!panelId || !periodId || typeof endedOn !== 'string') {
    return NextResponse.json({ ok: false, error: 'bad_date' }, { status: 400 })
  }

  const result = await endPeriod(getDb(), {
    panelId,
    userId: auth.user.id,
    periodId,
    endedOn,
  })
  if (!result.ok) return NextResponse.json(result, { status: 403 })

  return NextResponse.json(result)
}
