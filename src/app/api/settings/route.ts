import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getDb } from '@/db'
import { updatePreferences } from '@/lib/auth-service'
import { SESSION_COOKIE, getSessionUser } from '@/lib/session'
import { LOCALE_COOKIE } from '@/i18n'
import { THEME_COOKIE } from '@/lib/theme'

const YEAR = 365 * 24 * 60 * 60

export async function POST(req: Request) {
  const jar = await cookies()
  const token = jar.get(SESSION_COOKIE)?.value
  const { locale, theme, soundMuted, birthDate } = await req.json().catch(() => ({}))

  if (token) {
    const db = getDb()
    const me = await getSessionUser(db, token)
    if (me) {
      const result = await updatePreferences(db, me.id, {
        locale,
        theme,
        soundMuted,
        birthDate,
      })
      if (!result.ok) return NextResponse.json(result, { status: 400 })
    }
  }

  // Mirror onto cookies so the very first server render is correct, including
  // for a visitor who has not signed in yet.
  const res = NextResponse.json({ ok: true })
  if (locale) res.cookies.set(LOCALE_COOKIE, locale, { path: '/', maxAge: YEAR, sameSite: 'lax' })
  if (theme) res.cookies.set(THEME_COOKIE, theme, { path: '/', maxAge: YEAR, sameSite: 'lax' })
  return res
}
