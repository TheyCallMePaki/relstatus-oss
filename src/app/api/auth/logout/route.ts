import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getDb } from '@/db'
import { SESSION_COOKIE, destroySession } from '@/lib/session'

/**
 * Sign out.
 *
 * The row is deleted, not just the cookie: a token someone copied off the wire
 * has to stop working, and clearing only the cookie would leave it valid for
 * thirty more days. Answers `ok` either way — there is nothing to tell someone
 * who is already signed out.
 */
export async function POST() {
  const jar = await cookies()
  const token = jar.get(SESSION_COOKIE)?.value

  if (token) await destroySession(getDb(), token)

  const res = NextResponse.json({ ok: true })
  res.cookies.set(SESSION_COOKIE, '', { path: '/', maxAge: 0 })
  return res
}
