import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { requireUser } from '@/lib/api-auth'
import { deleteArchive } from '@/lib/panel-service'

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser()
  if ('response' in auth) return auth.response
  const { id } = await params
  const result = await deleteArchive(getDb(), id, auth.user.id)
  return NextResponse.json(result, { status: result.ok ? 200 : 400 })
}
