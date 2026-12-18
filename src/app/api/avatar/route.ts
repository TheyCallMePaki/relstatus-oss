import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { requireUser } from '@/lib/api-auth'
import { saveAvatarPart } from '@/lib/avatar'

/**
 * Save one part of your own avatar.
 *
 * `PUT`, not `POST` — setting the hair shape to `bob` twice is the same as
 * setting it once.
 *
 * **The user id comes from the session and nowhere else.** An avatar is a
 * person's own face; a request that could name someone else's id would be a
 * request to redraw their face for them. The body carries the part and the
 * value, and the value is checked against its list inside the service, because
 * these strings end up in generated SVG.
 */
export async function PUT(req: Request) {
  const auth = await requireUser()
  if ('response' in auth) return auth.response

  const { part, value } = await req.json().catch(() => ({}))
  if (typeof part !== 'string' || typeof value !== 'string') {
    return NextResponse.json({ ok: false, error: 'bad_value' }, { status: 400 })
  }

  const result = await saveAvatarPart(getDb(), { userId: auth.user.id, part, value })
  if (!result.ok) return NextResponse.json(result, { status: 400 })

  return NextResponse.json(result)
}
