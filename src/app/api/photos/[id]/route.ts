import { NextResponse } from 'next/server'
import { and, eq, isNull } from 'drizzle-orm'
import { getDb } from '@/db'
import { photos, journalEntries, panelMembers } from '@/db/schema'
import { requireUser } from '@/lib/api-auth'
import { getPanelAccess } from '@/lib/entitlement'
import { getStorage } from '@/lib/storage'

/**
 * Serve one image.
 *
 * Keys are random and unguessable, but that is obscurity, not access control.
 * The real check is here: you may see a photo if you uploaded it, or if it
 * hangs off a journal entry in a panel you belong to **and** your journal
 * section is live. An unentitled member gets 403 — the same rule the timeline
 * follows, enforced at the only door the bytes can leave through.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser()
  if ('response' in auth) return auth.response

  const { id } = await params
  const db = getDb()

  const [photo] = await db.select().from(photos).where(eq(photos.id, id)).limit(1)
  if (!photo) return NextResponse.json({ ok: false, error: 'not_found' }, { status: 404 })

  if (photo.uploaderUserId !== auth.user.id) {
    const [entry] = await db
      .select({ panelId: journalEntries.panelId })
      .from(journalEntries)
      .where(and(eq(journalEntries.photoId, id), isNull(journalEntries.deletedAt)))
      .limit(1)
    if (!entry) return NextResponse.json({ ok: false, error: 'not_found' }, { status: 404 })

    const [member] = await db
      .select()
      .from(panelMembers)
      .where(and(eq(panelMembers.panelId, entry.panelId), eq(panelMembers.userId, auth.user.id)))
      .limit(1)
    if (!member) return NextResponse.json({ ok: false, error: 'not_found' }, { status: 404 })

    const access = await getPanelAccess(db, entry.panelId, auth.user.id)
    if (!access || access.sections.journal !== 'live') {
      return NextResponse.json({ ok: false, error: 'not_entitled' }, { status: 403 })
    }
  }

  const wantsThumb = new URL(req.url).searchParams.get('size') === 'thumb'
  const bytes = await getStorage().get(wantsThumb ? photo.thumbKey : photo.fullKey)
  if (!bytes) return NextResponse.json({ ok: false, error: 'not_found' }, { status: 404 })

  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      'Content-Type': 'image/webp',
      // Private: this is one couple's photo, not something a proxy may keep.
      'Cache-Control': 'private, max-age=3600',
    },
  })
}
