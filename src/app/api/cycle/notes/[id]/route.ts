import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { requireUser } from '@/lib/api-auth'
import { deleteCycleNote } from '@/lib/cycle-service'

/**
 * Take back your own words. `not_yours` for anyone else — and for a note that
 * does not exist, so this cannot be used to ask whether one does.
 */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser()
  if ('response' in auth) return auth.response

  const { id } = await params
  const result = await deleteCycleNote(getDb(), { noteId: id, userId: auth.user.id })
  return NextResponse.json(result, { status: result.ok ? 200 : 403 })
}
