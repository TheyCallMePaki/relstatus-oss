import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'

export async function requireUser() {
  const user = await getCurrentUser()
  if (!user) {
    return {
      response: NextResponse.json({ ok: false, error: 'unauthenticated' }, { status: 401 }),
    }
  }
  return { user }
}
