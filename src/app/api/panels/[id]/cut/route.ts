import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { requireUser } from '@/lib/api-auth'
import { cutPanel } from '@/lib/panel-service'

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser()
  if ('response' in auth) return auth.response

  const { id } = await params
  const { deleteArchiveId } = await req.json().catch(() => ({}))
  const result = await cutPanel(getDb(), id, auth.user.id, { deleteArchiveId })
  return NextResponse.json(result, { status: result.ok ? 200 : 400 })
}
