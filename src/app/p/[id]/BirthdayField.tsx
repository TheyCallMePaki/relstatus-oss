'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { toLatinDigits } from '@/lib/digits'
import { fromJalali, jalaliMonthLength, toJalali } from '@/lib/jalali'
import type { Dictionary, Locale } from '@/i18n'

/**
 * Your birthday, asked for where your face is.
 *
 * This is the only thing in the product that writes `users.birthDate` — until
 * it existed, the calendar's birthdays could never fire, because nothing set
 * the date they derive from.
 *
 * **Asked in Jalali, stored Gregorian.** Nobody should have to convert their
 * own birthday, and the column is Gregorian for the same reason every other
 * date is: Jalali is a rendering concern.
 */
export function BirthdayField({
  dict,
  birthDate,
  locale,
}: {
  dict: Dictionary
  /** 'YYYY-MM-DD' Gregorian, as stored. */
  birthDate: string | null
  locale: Locale
}) {
  const saved = birthDate ? split(birthDate, locale) : null

  const [year, setYear] = useState(saved?.y ?? '')
  const [month, setMonth] = useState(saved?.m ?? '')
  const [day, setDay] = useState(saved?.d ?? '')
  const [has, setHas] = useState(birthDate !== null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  const errors = dict.profile.errors as unknown as Record<string, string>

  async function post(value: string | null) {
    setBusy(true)
    setError(null)
    setDone(false)
    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ birthDate: value }),
    })
    const data = await res.json().catch(() => ({ ok: false, error: 'generic' }))
    setBusy(false)
    if (!data.ok) return setError(errors[data.error] ?? errors.generic)
    setHas(value !== null)
    setDone(true)
  }

  function save() {
    // Persian digits in, Latin digits out: this is what a Persian keyboard types.
    const y = Number(toLatinDigits(year))
    const m = Number(toLatinDigits(month))
    const d = Number(toLatinDigits(day))

    // Half a date is not an error worth shouting about — there is just nothing
    // to save yet.
    if (!year.trim() || !month.trim() || !day.trim()) return
    if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) {
      return setError(errors.invalid_birth_date)
    }
    if (!isRealDay(y, m, d, locale)) return setError(errors.invalid_birth_date)

    post(toGregorianISO(y, m, d, locale))
  }

  function clear() {
    setYear('')
    setMonth('')
    setDay('')
    post(null)
  }

  return (
    <div className="flex flex-col gap-3">
      <span className="text-sm">{dict.profile.birthday}</span>

      <div className="flex gap-2">
        <Input label={dict.profile.year} value={year} onChange={setYear} inputMode="numeric" />
        <Input label={dict.profile.month} value={month} onChange={setMonth} inputMode="numeric" />
        <Input label={dict.profile.day} value={day} onChange={setDay} inputMode="numeric" />
      </div>

      <p className="text-xs text-[var(--muted)]">{dict.profile.birthdayNote}</p>

      {error && <p className="text-sm text-[var(--accent)]">{error}</p>}
      {done && !error && <p className="text-sm text-[var(--muted)]">{dict.profile.saved}</p>}

      <div className="flex items-center gap-3">
        <Button onClick={save} loading={busy}>
          {dict.profile.saveBirthday}
        </Button>
        {has && (
          <Button variant="ghost" onClick={clear} loading={busy}>
            {dict.profile.clearBirthday}
          </Button>
        )}
      </div>
    </div>
  )
}

/** A stored Gregorian day, in the parts the person entered it in. */
function split(iso: string, locale: Locale) {
  // Noon, so no timezone can move the day.
  const at = new Date(`${iso}T12:00:00Z`)
  if (locale === 'en') {
    const [y, m, d] = iso.split('-')
    return { y, m: String(Number(m)), d: String(Number(d)) }
  }
  const { jy, jm, jd } = toJalali(at)
  return { y: String(jy), m: String(jm), d: String(jd) }
}

function isRealDay(y: number, m: number, d: number, locale: Locale): boolean {
  if (m < 1 || m > 12 || d < 1) return false
  if (locale === 'en') {
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
    return y > 1000 && d <= last
  }
  // Esfand is 29 days in a common year and 30 in a leap one, and
  // jalaliMonthLength already knows which.
  return y > 1000 && d <= jalaliMonthLength(y, m)
}

function toGregorianISO(y: number, m: number, d: number, locale: Locale): string {
  if (locale === 'en') {
    return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  }
  return fromJalali(y, m, d).toISOString().slice(0, 10)
}
