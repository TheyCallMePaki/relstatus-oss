import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { sendDueReminders } from '@/lib/reminders'

/**
 * The endpoint a scheduler hits. **Nothing calls it yet** — `expireHolds` has
 * the same gap, and both get a real scheduler when the app is deployed to
 * Liara.
 *
 * Guarded by a shared secret, and answers **404 without it** rather than 403,
 * for the same reason `/admin` does: a 403 confirms the endpoint is real.
 */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET
  const offered = req.headers.get('x-cron-secret')

  if (!secret || offered !== secret) {
    return NextResponse.json({ ok: false, error: 'not_found' }, { status: 404 })
  }

  const result = await sendDueReminders(getDb(), new Date())
  return NextResponse.json({ ok: true, ...result })
}
