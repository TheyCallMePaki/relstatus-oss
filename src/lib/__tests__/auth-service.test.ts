import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import { eq } from 'drizzle-orm'
import { createTestDb } from '@/db/__tests__/testDb'
import { users } from '@/db/schema'
import { FakeSmsSender } from '@/lib/sms/fake'
import {
  requestOtp,
  verifyAndLogin,
  completeProfile,
  updatePreferences,
} from '@/lib/auth-service'
import { getSessionUser } from '@/lib/session'

let ctx: Awaited<ReturnType<typeof createTestDb>>
let sender: FakeSmsSender

beforeAll(async () => {
  ctx = await createTestDb()
})
afterAll(async () => {
  await ctx.close()
})
beforeEach(async () => {
  process.env.OTP_PEPPER = 'test-pepper'
  process.env.SESSION_SECRET = 'test-secret'
  await ctx.reset()
  sender = new FakeSmsSender()
})

function codeFromSms(s: FakeSmsSender): string {
  return s.otps.at(-1)!.code
}

async function loginFresh() {
  await requestOtp(ctx.db, sender, '09121234567')
  const res = await verifyAndLogin(ctx.db, '09121234567', codeFromSms(sender))
  if (!res.ok) throw new Error('login failed')
  const me = await getSessionUser(ctx.db, res.token)
  return { token: res.token, isNew: res.isNew, me: me! }
}

describe('requestOtp', () => {
  it('sends an SMS to the normalized number', async () => {
    const res = await requestOtp(ctx.db, sender, '0912 123 4567')
    expect(res.ok).toBe(true)
    expect(sender.otps).toHaveLength(1)
    expect(sender.otps[0].to).toBe('+989121234567')
  })

  it('rejects a bad number without sending', async () => {
    const res = await requestOtp(ctx.db, sender, '0812345')
    expect(res).toEqual({ ok: false, error: 'invalid_phone' })
    expect(sender.otps).toHaveLength(0)
  })

  it('rate limits after 3 requests', async () => {
    await requestOtp(ctx.db, sender, '09121234567')
    await requestOtp(ctx.db, sender, '09121234567')
    await requestOtp(ctx.db, sender, '09121234567')
    const res = await requestOtp(ctx.db, sender, '09121234567')
    expect(res).toEqual({ ok: false, error: 'rate_limited' })
  })
})

describe('verifyAndLogin', () => {
  it('creates a new user and flags isNew', async () => {
    const { isNew, me } = await loginFresh()
    expect(isNew).toBe(true)
    expect(me.phone).toBe('+989121234567')
  })

  it('reuses an existing user and clears isNew', async () => {
    await ctx.db
      .insert(users)
      .values({ phone: '+989121234567', nickname: 'سارا', gender: 'female' })
    const { isNew } = await loginFresh()
    expect(isNew).toBe(false)
  })

  it('rejects a wrong code', async () => {
    await requestOtp(ctx.db, sender, '09121234567')
    const res = await verifyAndLogin(ctx.db, '09121234567', '000000')
    expect(res).toEqual({ ok: false, error: 'invalid' })
  })
})

describe('completeProfile', () => {
  it('saves nickname and gender', async () => {
    const { me } = await loginFresh()
    const res = await completeProfile(ctx.db, me.id, 'سارا', 'female')
    expect(res.ok).toBe(true)
    const [row] = await ctx.db.select().from(users).where(eq(users.id, me.id))
    expect(row.nickname).toBe('سارا')
    expect(row.gender).toBe('female')
  })

  it('rejects an empty nickname', async () => {
    const { me } = await loginFresh()
    expect(await completeProfile(ctx.db, me.id, '   ', 'female')).toEqual({
      ok: false,
      error: 'invalid_nickname',
    })
  })
})

describe('updatePreferences', () => {
  it('saves locale and theme', async () => {
    const { me } = await loginFresh()
    const res = await updatePreferences(ctx.db, me.id, { locale: 'en', theme: 'dark' })
    expect(res.ok).toBe(true)
    const [row] = await ctx.db.select().from(users).where(eq(users.id, me.id))
    expect(row.locale).toBe('en')
    expect(row.theme).toBe('dark')
  })

  it('updates only what it is given', async () => {
    const { me } = await loginFresh()
    await updatePreferences(ctx.db, me.id, { theme: 'light' })
    const [row] = await ctx.db.select().from(users).where(eq(users.id, me.id))
    expect(row.locale).toBe('fa')
    expect(row.theme).toBe('light')
  })

  it('rejects an unknown locale', async () => {
    const { me } = await loginFresh()
    expect(await updatePreferences(ctx.db, me.id, { locale: 'de' as never })).toEqual({
      ok: false,
      error: 'invalid_locale',
    })
  })

  it('remembers that someone wants the sounds off', async () => {
    const { me } = await loginFresh()

    expect((await updatePreferences(ctx.db, me.id, { soundMuted: true })).ok).toBe(true)

    const [row] = await ctx.db.select().from(users).where(eq(users.id, me.id))
    expect(row.soundMuted).toBe(true)
    // And back on again — a mute toggle that only mutes is a trap.
    await updatePreferences(ctx.db, me.id, { soundMuted: false })
    const [again] = await ctx.db.select().from(users).where(eq(users.id, me.id))
    expect(again.soundMuted).toBe(false)
  })

  it('saves a birthday, which is what makes birthday reminders possible at all', async () => {
    const { me } = await loginFresh()

    expect((await updatePreferences(ctx.db, me.id, { birthDate: '1996-04-12' })).ok).toBe(true)

    const [row] = await ctx.db.select().from(users).where(eq(users.id, me.id))
    expect(row.birthDate).toBe('1996-04-12')
  })

  it('lets someone take their birthday back out', async () => {
    const { me } = await loginFresh()
    await updatePreferences(ctx.db, me.id, { birthDate: '1996-04-12' })

    expect((await updatePreferences(ctx.db, me.id, { birthDate: null })).ok).toBe(true)

    const [row] = await ctx.db.select().from(users).where(eq(users.id, me.id))
    expect(row.birthDate).toBeNull()
  })

  it('refuses a birthday that is not a date, or is in the future', async () => {
    const { me } = await loginFresh()

    expect(await updatePreferences(ctx.db, me.id, { birthDate: '12 فروردین' })).toEqual({
      ok: false,
      error: 'invalid_birth_date',
    })
    expect(await updatePreferences(ctx.db, me.id, { birthDate: '2999-01-01' })).toEqual({
      ok: false,
      error: 'invalid_birth_date',
    })
    // Nobody is 200. A typo in the year would otherwise sit there forever.
    expect(await updatePreferences(ctx.db, me.id, { birthDate: '1820-01-01' })).toEqual({
      ok: false,
      error: 'invalid_birth_date',
    })
  })
})
