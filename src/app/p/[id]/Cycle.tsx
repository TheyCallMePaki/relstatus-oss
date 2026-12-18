'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { interpolate, type Dictionary, type Locale } from '@/i18n'
import { formatDate } from '@/lib/format'
import { todayInTehran } from '@/lib/jalali'
import type { Cycle as CycleData, CyclePeriod } from '@/lib/cycle-service'

/**
 * The cycle, rendered differently for each of them over one shared record.
 *
 * She logs and writes; he reads, replies and gets the guide. That is a UI
 * difference on top of the same rows — the service is where the rule actually
 * lives, because a route is one bug away from being called by anyone.
 *
 * Nothing here decides what may be seen. When the section is not live the
 * server sends `visible: false` with no dates in it at all, and this draws
 * nothing; the grey block is `PanelSections`' job.
 */
export function Cycle({
  dict,
  panelId,
  meId,
  isFemale,
  canWrite,
  cycle,
  locale,
}: {
  dict: Dictionary
  panelId: string
  meId: string
  isFemale: boolean
  canWrite: boolean
  cycle: CycleData
  locale: Locale
}) {
  const [state, setState] = useState(cycle)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const errors = dict.cycle.errors as unknown as Record<string, string>
  const say = (code: string) => errors[code] ?? errors.generic

  if (!state.visible) return null

  async function send(url: string, method: string, body?: unknown) {
    setBusy(true)
    setError(null)
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const data = await res.json().catch(() => ({ ok: false, error: 'generic' }))
    setBusy(false)
    if (!data.ok) {
      setError(say(data.error))
      return null
    }
    return data
  }

  /** The server is the one that knows what the whole cycle looks like now. */
  async function refresh() {
    const res = await fetch(`/api/cycle?panelId=${encodeURIComponent(panelId)}`)
    const data = await res.json().catch(() => ({ ok: false }))
    if (data.ok) setState(data.cycle)
  }

  async function logStart() {
    // Today, by Tehran's clock, and never a date field: she is logging that it
    // started, not filling in a form.
    if (await send('/api/cycle', 'POST', { panelId, startedOn: todayInTehran() })) await refresh()
  }

  async function logEnd(periodId: string) {
    if (await send('/api/cycle', 'PATCH', { panelId, periodId, endedOn: todayInTehran() })) {
      await refresh()
    }
  }

  async function write(periodId: string) {
    if (!draft.trim()) return setError(say('empty'))
    if (await send('/api/cycle/notes', 'POST', { panelId, periodId, body: draft })) {
      setDraft('')
      await refresh()
    }
  }

  async function remove(noteId: string) {
    if (await send(`/api/cycle/notes/${noteId}`, 'DELETE')) await refresh()
  }

  const day = (value: string) =>
    // Noon, so no timezone can shift which day this was.
    formatDate(new Date(`${value}T12:00:00Z`), locale)

  const thread = (period: CyclePeriod) => (
    <div className="flex flex-col gap-2">
      {period.notes.map((note) => (
        <div
          key={note.id}
          className={`rounded-[var(--radius-cute)] p-3 text-sm ${
            note.authorUserId === meId ? 'bg-[var(--accent-soft)]' : 'bg-[var(--bg)]'
          }`}
        >
          {note.deleted ? (
            <span className="text-[var(--muted)] italic">{dict.cycle.deleted}</span>
          ) : (
            <span className="whitespace-pre-wrap">{note.body}</span>
          )}
          {!note.deleted && note.authorUserId === meId && (
            <button
              onClick={() => remove(note.id)}
              className="ms-3 text-xs text-[var(--muted)]"
            >
              {dict.cycle.delete}
            </button>
          )}
        </div>
      ))}
    </div>
  )

  const composer = (period: CyclePeriod) => {
    // He can only reply, so there has to be something to reply to. The service
    // enforces it; this keeps the box from appearing where it would only fail.
    const hasSomethingToReplyTo = period.notes.some((n) => !n.deleted)
    if (!isFemale && !hasSomethingToReplyTo) return null
    if (!canWrite) return null

    return (
      <div className="flex flex-col gap-2">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={isFemale ? dict.cycle.notePlaceholder : dict.cycle.replyPlaceholder}
          rows={2}
          className="w-full resize-none rounded-[var(--radius-cute)] bg-[var(--bg)] p-3 outline-none"
        />
        <div className="self-start">
          <Button onClick={() => write(period.id)} loading={busy}>
            {dict.cycle.send}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {error && <p className="text-sm text-[var(--accent)]">{error}</p>}

      {state.current ? (
        <div className="flex flex-col gap-3">
          <span>{interpolate(dict.cycle.ongoing, { date: day(state.current.startedOn) })}</span>
          {isFemale && canWrite && (
            <div className="self-start">
              <Button variant="ghost" onClick={() => logEnd(state.current!.id)} loading={busy}>
                {dict.cycle.logEnd}
              </Button>
            </div>
          )}
          {thread(state.current)}
          {composer(state.current)}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-[var(--muted)]">
            {isFemale ? dict.cycle.emptyHers : dict.cycle.emptyHis}
          </p>
          {isFemale && canWrite && (
            <div className="self-start">
              <Button onClick={logStart} loading={busy}>
                {dict.cycle.logStart}
              </Button>
            </div>
          )}
        </div>
      )}

      {state.past.length > 0 && (
        // Behind a tap, and grey when opened: context, deliberately quiet. Not
        // a chart, and not on the front of the screen.
        <details>
          <summary className="cursor-pointer text-sm text-[var(--muted)]">
            {dict.cycle.showPast}
          </summary>
          <div className="mt-3 flex flex-col gap-3 text-[var(--muted)]">
            {state.past.map((period) => (
              <div key={period.id} className="flex flex-col gap-2">
                <span className="text-sm">
                  {interpolate(dict.cycle.ended, {
                    date: day(period.startedOn),
                    date2: period.endedOn ? day(period.endedOn) : '',
                  })}
                </span>
                {thread(period)}
              </div>
            ))}
          </div>
        </details>
      )}

      {!isFemale && (
        // His side only. She does not need her own body explained to her.
        <details>
          <summary className="cursor-pointer text-sm text-[var(--muted)]">
            {dict.cycle.guideTitle}
          </summary>
          <div className="mt-2 flex flex-col gap-2 text-sm">
            <p className="text-[var(--muted)]">{dict.cycle.guideIntro}</p>
            <p>{dict.cycle.guide1}</p>
            <p>{dict.cycle.guide2}</p>
            <p>{dict.cycle.guide3}</p>
            <p>{dict.cycle.guide4}</p>
          </div>
        </details>
      )}
    </div>
  )
}
