import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { requireUser } from '@/lib/api-auth'
import { createEvent, listMonth } from '@/lib/calendar-service'

/**
 * A Jalali month of plans and birthdays.
 *
 * **Viewing the calendar is free** — it is one of the sections that stays open
 * without a subscription, so there is no entitlement check here. Writing is
 * gated inside `createEvent` via `canWrite`. Do not add a check that
 * accidentally paywalls the view.
 */
export async function GET(req: Request) {
  const auth = await requireUser()
  if ('response' in auth) return auth.response

  const url = new URL(req.url)
  const panelId = url.searchParams.get('panelId')
  const jy = Number(url.searchParams.get('jy'))
  const jm = Number(url.searchParams.get('jm'))

  if (!panelId || !Number.isInteger(jy) || !Number.isInteger(jm) || jm < 1 || jm > 12) {
    return NextResponse.json({ ok: false, error: 'bad_request' }, { status: 400 })
  }

  try {
    const month = await listMonth(getDb(), { panelId, userId: auth.user.id, jy, jm })
    return NextResponse.json({ ok: true, ...month })
  } catch {
    // A stranger learns nothing, not even that the panel exists.
    return NextResponse.json({ ok: false, error: 'not_member' }, { status: 404 })
  }
}

export async function POST(req: Request) {
  const auth = await requireUser()
  if ('response' in auth) return auth.response

  const { panelId, title, at, remindMinutesBefore } = await req.json().catch(() => ({}))
  if (!panelId || typeof title !== 'string' || !at) {
    return NextResponse.json({ ok: false, error: 'bad_request' }, { status: 400 })
  }

  const when = new Date(at)
  if (Number.isNaN(when.getTime())) {
    return NextResponse.json({ ok: false, error: 'bad_request' }, { status: 400 })
  }

  const result = await createEvent(getDb(), {
    panelId,
    userId: auth.user.id,
    title,
    at: when,
    remindMinutesBefore: remindMinutesBefore ?? null,
  })

  return NextResponse.json(result, { status: result.ok ? 200 : 403 })
}
