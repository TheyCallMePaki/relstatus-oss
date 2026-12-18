import { createHmac, randomBytes } from 'node:crypto'
import { and, eq, gt } from 'drizzle-orm'
import { sessions, users } from '@/db/schema'

export const SESSION_COOKIE = 'rs_session'
export const SESSION_TTL_DAYS = 30

function hashToken(token: string): string {
  const secret = process.env.SESSION_SECRET
  if (!secret) throw new Error('SESSION_SECRET is not set')
  return createHmac('sha256', secret).update(token).digest('hex')
}

/* eslint-disable @typescript-eslint/no-explicit-any */
type Db = any

export async function createSession(db: Db, userId: string): Promise<string> {
  const token = randomBytes(32).toString('base64url')
  await db.insert(sessions).values({
    userId,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000),
  })
  return token
}

export async function getSessionUser(db: Db, token: string) {
  const [row] = await db
    .select({
      id: users.id,
      phone: users.phone,
      nickname: users.nickname,
      gender: users.gender,
      locale: users.locale,
      theme: users.theme,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())))
    .limit(1)
  return row ?? null
}

export async function destroySession(db: Db, token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)))
}
