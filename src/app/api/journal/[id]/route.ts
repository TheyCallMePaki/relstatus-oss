import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { requireUser } from '@/lib/api-auth'
import { editEntry, deleteEntry } from '@/lib/journal-service'

/** Edit your own words. `not_yours` for anyone else — see journal-service. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser()
  if ('response' in auth) return auth.response

  const { id } = await params
  const { body } = await req.json().catch(() => ({}))
  if (typeof body !== 'string') {
    return NextResponse.json({ ok: false, error: 'empty' }, { status: 400 })
  }

  const result = await editEntry(getDb(), { entryId: id, userId: auth.user.id, body })
  return NextResponse.json(result, { status: result.ok ? 200 : 403 })
}

/** Delete your own entry. Text leaves a marker; a photo goes for real. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser()
  if ('response' in auth) return auth.response

  const { id } = await params
  const result = await deleteEntry(getDb(), { entryId: id, userId: auth.user.id })
  return NextResponse.json(result, { status: result.ok ? 200 : 403 })
}
