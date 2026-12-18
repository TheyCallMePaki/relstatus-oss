import { cookies } from 'next/headers'
import { getDb } from '@/db'
import { SESSION_COOKIE, getSessionUser } from '@/lib/session'

export async function getCurrentUser() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  if (!token) return null
  return getSessionUser(getDb(), token)
}
