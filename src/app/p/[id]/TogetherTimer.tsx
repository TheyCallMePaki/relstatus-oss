'use client'

import { useEffect, useState } from 'react'
import { interpolate, type Dictionary } from '@/i18n'
import { toPersianDigits } from '@/lib/digits'
import { timeTogether } from '@/lib/together'
import { Button } from '@/components/ui/Button'

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * The live counter since they started dating.
 *
 * It ticks every second on purpose — a number that visibly moves is the
 * emotional centre of this screen, and a static "3 years, 2 months" is just a
 * fact. Rendered client-side because it has to move; the server never sends a
 * formatted string that would be stale the instant it arrives.
 */
export function TogetherTimer({
  dict,
  since,
}: {
  dict: Dictionary
  since: Date | string
}) {
  const [now, setNow] = useState<Date | null>(null)

  useEffect(() => {
    setNow(new Date())
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])

  // Nothing until the client has a clock: server and client would otherwise
  // disagree on the second and React would complain about the mismatch.
  if (!now) return null

  const t = timeTogether(new Date(since), now)
  const clock = `${pad(t.hours)}:${pad(t.minutes)}:${pad(t.seconds)}`

  return (
    <div className="flex flex-col items-center gap-1 py-4" data-testid="together-timer">
      <span className="text-sm text-[var(--muted)]">{dict.panels.together}</span>
      <span className="text-2xl">
        {interpolate(dict.panels.togetherParts, {
          years: toPersianDigits(String(t.years)),
          months: toPersianDigits(String(t.months)),
          days: toPersianDigits(String(t.days)),
        })}
      </span>
      <span
        className="font-mono text-lg text-[var(--accent)]"
        style={{ direction: 'ltr' }}
        aria-label={dict.panels.togetherClock}
      >
        {toPersianDigits(clock)}
      </span>
    </div>
  )
}

/**
 * Shown instead of the timer until someone says when they started. One field
 * and one button — asking for this should feel like a nice question, not a
 * form.
 */
export function SetStartDate({ dict, panelId }: { dict: Dictionary; panelId: string }) {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)

  async function save() {
    if (!value) return
    setBusy(true)
    await fetch(`/api/panels/${panelId}/start-date`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ startedDatingAt: new Date(value).toISOString() }),
    })
    setBusy(false)
    location.reload()
  }

  return (
    <div className="flex flex-col items-center gap-2 py-4">
      <span className="text-sm text-[var(--muted)]">{dict.panels.setStartDate}</span>
      <input
        type="datetime-local"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        aria-label={dict.panels.setStartDate}
        className="rounded-[var(--radius-cute)] bg-[var(--bg)] p-3 outline-none"
      />
      <Button onClick={save} loading={busy}>
        {dict.panels.saveStartDate}
      </Button>
      <span className="text-xs text-[var(--muted)]">{dict.panels.startDateHint}</span>
    </div>
  )
}
