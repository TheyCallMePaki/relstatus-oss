'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { interpolate, type Dictionary } from '@/i18n'
import { toPersianDigits } from '@/lib/digits'
import {
  monthGrid,
  toJalali,
  fromJalali,
  JALALI_MONTHS,
  WEEKDAYS_FA,
} from '@/lib/jalali'
import type { CalendarEvent, Birthday } from '@/lib/calendar-service'

type Month = { events: CalendarEvent[]; birthdays: Birthday[] }

/**
 * The shared month.
 *
 * Viewing is free — this renders for everyone in the panel. `canWrite` only
 * decides whether the composer appears.
 */
export function Calendar({
  dict,
  panelId,
  canWrite,
  initialYear,
  initialMonth,
  initial,
  panelStartedAt,
}: {
  dict: Dictionary
  panelId: string
  canWrite: boolean
  initialYear: number
  initialMonth: number
  initial: Month
  /** The relationship's calendar begins when the panel does. */
  panelStartedAt?: Date | string | null
}) {
  const [jy, setJy] = useState(initialYear)
  const [jm, setJm] = useState(initialMonth)
  const [month, setMonth] = useState<Month>(initial)
  const [title, setTitle] = useState('')
  const [when, setWhen] = useState('')
  const [remind, setRemind] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Today is read on the client only: the server's "today" and the browser's
  // can differ, and React would call that a hydration mismatch.
  const [today, setToday] = useState<Date | null>(null)
  useEffect(() => setToday(new Date()), [])

  const startedAt = panelStartedAt ? new Date(panelStartedAt) : null

  const errors = dict.calendar.errors as unknown as Record<string, string>
  const say = (code: string) => errors[code] ?? errors.generic

  async function load(y: number, m: number) {
    setBusy(true)
    const res = await fetch(`/api/calendar?panelId=${encodeURIComponent(panelId)}&jy=${y}&jm=${m}`)
    const data = await res.json()
    setBusy(false)
    if (!data.ok) return setError(say(data.error))
    setJy(y)
    setJm(m)
    setMonth({ events: data.events, birthdays: data.birthdays })
  }

  const step = (by: number) => {
    const next = jm + by
    if (next < 1) return load(jy - 1, 12)
    if (next > 12) return load(jy + 1, 1)
    return load(jy, next)
  }

  async function add() {
    if (!title.trim()) return setError(say('empty'))
    setBusy(true)
    setError(null)

    const res = await fetch('/api/calendar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        panelId,
        title,
        at: when || new Date().toISOString(),
        remindMinutesBefore: remind ? Number(remind) : null,
      }),
    })
    const data = await res.json()
    setBusy(false)
    if (!data.ok) return setError(say(data.error))

    setTitle('')
    setWhen('')
    await load(jy, jm)
  }

  async function remove(id: string) {
    setBusy(true)
    await fetch(`/api/calendar/${id}`, { method: 'DELETE' })
    setBusy(false)
    await load(jy, jm)
  }

  const dayHasSomething = (day: Date) => {
    const { jd } = toJalali(day)
    return (
      month.events.some((e) => toJalali(new Date(e.at)).jd === jd) ||
      month.birthdays.some((b) => b.jd === jd)
    )
  }

  const sameDay = (a: Date, b: Date) => {
    const x = toJalali(a)
    const y = toJalali(b)
    return x.jy === y.jy && x.jm === y.jm && x.jd === y.jd
  }

  /**
   * Four states, and the order matters — a day before the panel existed stays
   * grey even if it is somehow today.
   *
   * Before the panel: grey and dead, because their calendar begins when they
   * do. Today: the accent, the one bright thing on the grid. Something on it:
   * a soft accent tint. Nothing on it: near-white — quiet, but alive.
   */
  const dayClass = (day: Date) => {
    if (startedAt && day < startedAt) return 'text-[var(--border)]'
    if (today && sameDay(day, today)) {
      return 'inline-block rounded-full bg-[var(--accent)] px-2 py-1 text-white'
    }
    if (dayHasSomething(day)) {
      return 'inline-block rounded-full bg-[var(--accent-soft)] px-2 py-1'
    }
    return 'inline-block rounded-full bg-[var(--surface)] px-2 py-1 text-[var(--muted)]'
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <button onClick={() => step(-1)} aria-label={dict.calendar.prevMonth}>
          ‹
        </button>
        <span className="flex-1 text-center">
          {JALALI_MONTHS[jm - 1]} {toPersianDigits(String(jy))}
        </span>
        <button onClick={() => step(1)} aria-label={dict.calendar.nextMonth}>
          ›
        </button>
      </div>

      <table className="w-full table-fixed text-center text-sm">
        <thead>
          <tr>
            {WEEKDAYS_FA.map((d, i) => (
              <th key={i} className="pb-2 font-normal text-[var(--muted)]">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthGrid(jy, jm).map((week, wi) => (
            <tr key={wi}>
              {week.map((day, di) => (
                <td key={di} className="py-1">
                  {day && (
                    <span className={dayClass(day)}>
                      {toPersianDigits(String(toJalali(day).jd))}
                    </span>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {month.birthdays.map((b) => (
        <p key={b.userId} className="text-sm text-[var(--accent)]">
          {interpolate(dict.calendar.birthday, { name: b.nickname ?? '' })} —{' '}
          {toPersianDigits(String(b.jd))}
        </p>
      ))}

      {month.events.length === 0 && month.birthdays.length === 0 && (
        <p className="text-[var(--muted)]">{dict.calendar.noPlans}</p>
      )}

      {month.events.map((e) => (
        <div key={e.id} className="flex items-center gap-3 text-sm">
          <span className="text-[var(--muted)]">
            {toPersianDigits(String(toJalali(new Date(e.at)).jd))}
          </span>
          <span className="flex-1">{e.title}</span>
          <button onClick={() => remove(e.id)} className="text-[var(--muted)]">
            ✕
          </button>
        </div>
      ))}

      {error && <p className="text-sm text-[var(--accent)]">{error}</p>}

      {canWrite && (
        <div className="flex flex-col gap-2">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={dict.calendar.title}
            className="rounded-[var(--radius-cute)] bg-[var(--bg)] p-3 outline-none"
          />
          <input
            type="datetime-local"
            value={when}
            onChange={(e) => setWhen(e.target.value)}
            aria-label={dict.calendar.when}
            className="rounded-[var(--radius-cute)] bg-[var(--bg)] p-3 outline-none"
          />
          <select
            value={remind}
            onChange={(e) => setRemind(e.target.value)}
            aria-label={dict.calendar.remindMe}
            className="rounded-[var(--radius-cute)] bg-[var(--bg)] p-3 outline-none"
          >
            <option value="">{dict.calendar.remindNone}</option>
            <option value="60">{dict.calendar.remind60}</option>
            <option value="1440">{dict.calendar.remind1440}</option>
          </select>
          <Button onClick={add} loading={busy}>
            {dict.calendar.save}
          </Button>
        </div>
      )}
    </div>
  )
}

/** Today, in Jalali — what the panel page opens on. */
export function currentJalaliMonth(now = new Date()) {
  const { jy, jm } = toJalali(now)
  return { jy, jm, start: fromJalali(jy, jm, 1) }
}
