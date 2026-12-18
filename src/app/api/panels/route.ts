import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { requireUser } from '@/lib/api-auth'
import { createPanel, listPanels } from '@/lib/panel-service'

export async function GET() {
  const auth = await requireUser()
  if ('response' in auth) return auth.response
  return NextResponse.json({ ok: true, panels: await listPanels(getDb(), auth.user.id) })
}

export async function POST(req: Request) {
  const auth = await requireUser()
  if ('response' in auth) return auth.response

  const { name } = await req.json().catch(() => ({ name: null }))
  const gender = auth.user.gender
  if (gender !== 'female' && gender !== 'male') {
    return NextResponse.json({ ok: false, error: 'invalid_gender' }, { status: 400 })
  }

  const panel = await createPanel(getDb(), auth.user.id, gender, name ?? undefined)
  return NextResponse.json({ ok: true, id: panel.id })
}
