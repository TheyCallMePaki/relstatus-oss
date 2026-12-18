import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { requireUser } from '@/lib/api-auth'
import { createEntry, listEntries } from '@/lib/journal-service'
import { getPanelAccess } from '@/lib/entitlement'

/**
 * A page of entries.
 *
 * Entitlement is checked here and not only in the service, because this is the
 * boundary where content would actually leave the building. An unentitled
 * member gets 403 and no rows — never rows the client is trusted to hide.
 */
export async function GET(req: Request) {
  const auth = await requireUser()
  if ('response' in auth) return auth.response

  const url = new URL(req.url)
  const panelId = url.searchParams.get('panelId')
  if (!panelId) return NextResponse.json({ ok: false, error: 'missing_panel' }, { status: 400 })

  const db = getDb()
  const access = await getPanelAccess(db, panelId, auth.user.id)
  if (!access) return NextResponse.json({ ok: false, error: 'not_member' }, { status: 404 })
  if (access.sections.journal !== 'live') {
    return NextResponse.json({ ok: false, error: 'not_entitled' }, { status: 403 })
  }

  const before = url.searchParams.get('before') ?? undefined
  const page = await listEntries(db, { panelId, userId: auth.user.id, before })
  return NextResponse.json({ ok: true, ...page })
}

export async function POST(req: Request) {
  const auth = await requireUser()
  if ('response' in auth) return auth.response

  const { panelId, body, photoId } = await req.json().catch(() => ({}))
  if (!panelId) return NextResponse.json({ ok: false, error: 'missing_panel' }, { status: 400 })

  const result = await createEntry(getDb(), {
    panelId,
    userId: auth.user.id,
    body,
    photoId,
  })
  if (!result.ok) return NextResponse.json(result, { status: 403 })

  return NextResponse.json(result)
}
