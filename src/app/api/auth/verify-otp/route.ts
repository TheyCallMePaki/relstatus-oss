import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { verifyAndLogin } from '@/lib/auth-service'
import { SESSION_COOKIE, SESSION_TTL_DAYS } from '@/lib/session'

export async function POST(req: Request) {
  const { phone, code } = await req.json().catch(() => ({ phone: '', code: '' }))
  const result = await verifyAndLogin(getDb(), String(phone ?? ''), String(code ?? ''))
  if (!result.ok) return NextResponse.json(result, { status: 400 })

  const res = NextResponse.json({ ok: true, isNew: result.isNew })
  res.cookies.set(SESSION_COOKIE, result.token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_DAYS * 24 * 60 * 60,
  })
  return res
}
