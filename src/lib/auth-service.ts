import { eq } from 'drizzle-orm'
import { users } from '@/db/schema'
import { normalizePhone } from '@/lib/phone'
import { issueOtp, verifyOtp, RateLimitError } from '@/lib/otp'
import type { SmsSender } from '@/lib/sms'
import { createSession } from '@/lib/session'
import type { Locale } from '@/i18n'
import type { ThemePreference } from '@/lib/theme'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Db = any

export async function requestOtp(db: Db, sender: SmsSender, rawPhone: string) {
  const phone = normalizePhone(rawPhone)
  if (!phone) return { ok: false as const, error: 'invalid_phone' as const }

  try {
    const { code } = await issueOtp(db, phone)
    await sender.sendOtp(phone, code)
    return { ok: true as const }
  } catch (e) {
    if (e instanceof RateLimitError) return { ok: false as const, error: 'rate_limited' as const }
    throw e
  }
}

export async function verifyAndLogin(db: Db, rawPhone: string, code: string) {
  const phone = normalizePhone(rawPhone)
  if (!phone) return { ok: false as const, error: 'invalid_phone' as const }

  const result = await verifyOtp(db, phone, code)
  if (result !== 'ok') return { ok: false as const, error: result }

  const [existing] = await db.select().from(users).where(eq(users.phone, phone)).limit(1)
  let userId: string
  let isNew = false

  if (existing) {
    userId = existing.id
  } else {
    const [created] = await db.insert(users).values({ phone }).returning()
    userId = created.id
    isNew = true
  }

  const token = await createSession(db, userId)
  return { ok: true as const, token, isNew }
}

export async function completeProfile(
  db: Db,
  userId: string,
  nickname: string,
  gender: 'female' | 'male',
) {
  const trimmed = nickname.trim()
  if (trimmed.length < 1 || trimmed.length > 40) {
    return { ok: false as const, error: 'invalid_nickname' as const }
  }
  if (gender !== 'female' && gender !== 'male') {
    return { ok: false as const, error: 'invalid_gender' as const }
  }
  await db.update(users).set({ nickname: trimmed, gender }).where(eq(users.id, userId))
  return { ok: true as const }
}

export async function updatePreferences(
  db: Db,
  userId: string,
  prefs: {
    locale?: Locale
    theme?: ThemePreference
    soundMuted?: boolean
    /** 'YYYY-MM-DD', or null to take it back out. */
    birthDate?: string | null
  },
) {
  const patch: Record<string, string | boolean | null> = {}

  if (prefs.locale !== undefined) {
    if (prefs.locale !== 'fa' && prefs.locale !== 'en') {
      return { ok: false as const, error: 'invalid_locale' as const }
    }
    patch.locale = prefs.locale
  }

  if (prefs.theme !== undefined) {
    if (!['auto', 'light', 'dark'].includes(prefs.theme)) {
      return { ok: false as const, error: 'invalid_theme' as const }
    }
    patch.theme = prefs.theme
  }

  if (prefs.soundMuted !== undefined) {
    if (typeof prefs.soundMuted !== 'boolean') {
      return { ok: false as const, error: 'invalid_sound' as const }
    }
    patch.soundMuted = prefs.soundMuted
  }

  if (prefs.birthDate !== undefined) {
    // Null is a real choice: somebody who put their birthday in should be able
    // to take it out again, and that is not the same as leaving it unset.
    if (prefs.birthDate === null) {
      patch.birthDate = null
    } else if (!isBirthDate(prefs.birthDate)) {
      return { ok: false as const, error: 'invalid_birth_date' as const }
    } else {
      patch.birthDate = prefs.birthDate
    }
  }

  if (Object.keys(patch).length === 0) return { ok: true as const }

  await db.update(users).set(patch).where(eq(users.id, userId))
  return { ok: true as const }
}

/**
 * A day that exists, is not in the future, and is not absurd.
 *
 * This is the only thing that ever writes `users.birthDate`, and that column is
 * what the calendar derives birthdays from — so an unchecked typo here turns
 * into a reminder that fires on the wrong day forever. The upper bound is 130
 * years, which refuses a mistyped year without arguing with anyone about their
 * age; whether someone is old enough to be here is a signup question, not a
 * settings one.
 */
const MAX_AGE_YEARS = 130

function isBirthDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false

  const at = new Date(`${value}T12:00:00Z`)
  if (Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== value) return false

  const now = Date.now()
  if (at.getTime() > now) return false
  return at.getTime() >= now - MAX_AGE_YEARS * 365.25 * 86_400_000
}
