import { NextResponse } from 'next/server'
import { normalizePhone } from '@/lib/phone'
import { requireUser } from '@/lib/api-auth'

/**
 * Admins are an env allowlist, not a database column. There is no screen for
 * granting the flag, one person needs it, and on Liara it is an env var away
 * from being revoked.
 */
export function adminPhones(): string[] {
  return (process.env.ADMIN_PHONES ?? '')
    .split(',')
    .map((entry) => normalizePhone(entry))
    .filter((phone): phone is string => phone !== null)
}

export function isAdminPhone(phone: string): boolean {
  const normalized = normalizePhone(phone)
  if (!normalized) return false
  return adminPhones().includes(normalized)
}

/**
 * 404, not 403 — a stranger poking at /api/admin learns nothing about whether
 * the route exists.
 */
export async function requireAdmin() {
  const auth = await requireUser()
  if ('response' in auth) return auth
  if (!isAdminPhone(auth.user.phone)) {
    return { response: NextResponse.json({ ok: false, error: 'not_found' }, { status: 404 }) }
  }
  return { user: auth.user }
}
