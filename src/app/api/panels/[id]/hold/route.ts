import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { getDb } from '@/db'
import { panelMembers } from '@/db/schema'
import { requireUser } from '@/lib/api-auth'
import { requestHold, resumePanel } from '@/lib/panel-service'
import { extendForHold } from '@/lib/billing-service'

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser()
  if ('response' in auth) return auth.response
  const { id } = await params
  const result = await requestHold(getDb(), id, auth.user.id)
  return NextResponse.json(result, { status: result.ok ? 200 : 400 })
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser()
  if ('response' in auth) return auth.response

  const db = getDb()
  const { id } = await params
  const result = await resumePanel(db, id, auth.user.id)
  if (!result.ok) return NextResponse.json(result, { status: 400 })

  // Nobody pays for a week they were locked out of. Both partners get the
  // held days back.
  if (result.daysHeld > 0) {
    const members = await db.select().from(panelMembers).where(eq(panelMembers.panelId, id))
    for (const member of members) {
      await extendForHold(db, member.userId, result.daysHeld)
    }
  }

  return NextResponse.json(result)
}
