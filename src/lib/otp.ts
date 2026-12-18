import { createHmac, randomInt, timingSafeEqual } from 'node:crypto'
import { and, desc, eq, gt, isNull } from 'drizzle-orm'
import { otpRequests } from '@/db/schema'

const TTL_MS = 5 * 60 * 1000
const MAX_ACTIVE_PER_PHONE = 3
const MAX_ATTEMPTS = 5

export class RateLimitError extends Error {
  constructor() {
    super('too many OTP requests')
    this.name = 'RateLimitError'
  }
}

export function generateCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0')
}

export function hashCode(code: string): string {
  const pepper = process.env.OTP_PEPPER
  if (!pepper) throw new Error('OTP_PEPPER is not set')
  return createHmac('sha256', pepper).update(code).digest('hex')
}

function equals(a: string, b: string): boolean {
  const ab = Buffer.from(a)
  const bb = Buffer.from(b)
  if (ab.length !== bb.length) return false
  return timingSafeEqual(ab, bb)
}

/* eslint-disable @typescript-eslint/no-explicit-any */
type Db = any

export async function issueOtp(db: Db, phone: string): Promise<{ code: string }> {
  const active = await db
    .select()
    .from(otpRequests)
    .where(
      and(
        eq(otpRequests.phone, phone),
        isNull(otpRequests.consumedAt),
        gt(otpRequests.expiresAt, new Date()),
      ),
    )
  if (active.length >= MAX_ACTIVE_PER_PHONE) throw new RateLimitError()

  const code = generateCode()
  await db.insert(otpRequests).values({
    phone,
    codeHash: hashCode(code),
    expiresAt: new Date(Date.now() + TTL_MS),
  })
  return { code }
}

export async function verifyOtp(
  db: Db,
  phone: string,
  code: string,
): Promise<'ok' | 'invalid' | 'expired' | 'too_many_attempts'> {
  const [row] = await db
    .select()
    .from(otpRequests)
    .where(and(eq(otpRequests.phone, phone), isNull(otpRequests.consumedAt)))
    .orderBy(desc(otpRequests.createdAt))
    .limit(1)

  if (!row) return 'expired'
  if (row.expiresAt.getTime() <= Date.now()) return 'expired'
  if (row.attempts >= MAX_ATTEMPTS) return 'too_many_attempts'

  if (!equals(hashCode(code), row.codeHash)) {
    await db
      .update(otpRequests)
      .set({ attempts: row.attempts + 1 })
      .where(eq(otpRequests.id, row.id))
    return 'invalid'
  }

  await db
    .update(otpRequests)
    .set({ consumedAt: new Date() })
    .where(eq(otpRequests.id, row.id))
  return 'ok'
}
