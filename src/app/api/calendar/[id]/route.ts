import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { requireUser } from '@/lib/api-auth'
import { deleteEvent } from '@/lib/calendar-service'

/** Either partner may delete any event — see calendar-service for why. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser()
  if ('response' in auth) return auth.response

  const { id } = await params
  const result = await deleteEvent(getDb(), { eventId: id, userId: auth.user.id })
  return NextResponse.json(result, { status: result.ok ? 200 : 403 })
}
