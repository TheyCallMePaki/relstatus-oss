'use client'

import { useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { formatDate } from '@/lib/format'
import type { Dictionary, Locale } from '@/i18n'
import type { JournalEntry } from '@/lib/journal-service'

type Page = { entries: JournalEntry[]; hasMore: boolean }

/**
 * The shared timeline.
 *
 * Everything here arrived from the server already filtered — a deleted entry
 * comes down with no body at all, and an unentitled member never reaches this
 * component in the first place. Nothing is hidden in CSS.
 */
export function Journal({
  dict,
  panelId,
  meId,
  canWrite,
  initial,
  locale = 'fa',
}: {
  dict: Dictionary
  panelId: string
  meId: string
  canWrite: boolean
  initial: Page
  locale?: Locale
}) {
  const [entries, setEntries] = useState(initial.entries)
  const [hasMore, setHasMore] = useState(initial.hasMore)
  const [body, setBody] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const errors = dict.journal.errors as unknown as Record<string, string>
  const say = (code: string) => errors[code] ?? errors.generic

  async function showMore() {
    setBusy(true)
    const oldest = entries[entries.length - 1]
    const res = await fetch(
      `/api/journal?panelId=${encodeURIComponent(panelId)}&before=${encodeURIComponent(oldest.id)}`,
    )
    const data = await res.json()
    setBusy(false)
    if (!data.ok) return setError(say(data.error))
    // Append. Replacing would throw away everything the person scrolled past.
    setEntries((current) => [...current, ...data.entries])
    setHasMore(data.hasMore)
  }

  async function post() {
    const file = fileInput.current?.files?.[0]
    if (!body.trim() && !file) return setError(say('empty'))

    setBusy(true)
    setError(null)

    let photoId: string | undefined
    if (file) {
      const form = new FormData()
      form.append('file', file)
      const uploaded = await (await fetch('/api/photos', { method: 'POST', body: form })).json()
      if (!uploaded.ok) {
        setBusy(false)
        const photoErrors = dict.photos.errors as unknown as Record<string, string>
        return setError(photoErrors[uploaded.error] ?? photoErrors.generic)
      }
      photoId = uploaded.photoId
    }

    const res = await fetch('/api/journal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ panelId, body, photoId }),
    })
    const data = await res.json()
    setBusy(false)
    if (!data.ok) return setError(say(data.error))

    setEntries((current) => [data.entry, ...current])
    setBody('')
    if (fileInput.current) fileInput.current.value = ''
  }

  async function saveEdit(id: string) {
    setBusy(true)
    const res = await fetch(`/api/journal/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: draft }),
    })
    const data = await res.json()
    setBusy(false)
    if (!data.ok) return setError(say(data.error))

    setEntries((current) => current.map((e) => (e.id === id ? data.entry : e)))
    setEditing(null)
  }

  async function remove(id: string) {
    setBusy(true)
    const res = await fetch(`/api/journal/${id}`, { method: 'DELETE' })
    const data = await res.json()
    setBusy(false)
    if (!data.ok) return setError(say(data.error))

    // The server decides what a delete leaves behind: text keeps its place as
    // a marker, a photo goes. Re-reading the page is how we find out which.
    const fresh = await (
      await fetch(`/api/journal?panelId=${encodeURIComponent(panelId)}`)
    ).json()
    if (fresh.ok) {
      setEntries(fresh.entries)
      setHasMore(fresh.hasMore)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {canWrite && (
        <Card>
          <div className="flex flex-col gap-3">
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={dict.journal.placeholder}
              rows={3}
              className="w-full resize-none rounded-[var(--radius-cute)] bg-[var(--bg)] p-3 outline-none"
            />
            <div className="flex items-center gap-3">
              <input ref={fileInput} type="file" accept="image/jpeg,image/png" className="text-sm" />
              <div className="ms-auto">
                <Button onClick={post} loading={busy}>
                  {dict.journal.post}
                </Button>
              </div>
            </div>
            <p className="text-xs text-[var(--muted)]">{dict.photos.privacyNote}</p>
          </div>
        </Card>
      )}

      {error && <p className="text-sm text-[var(--accent)]">{error}</p>}

      {entries.length === 0 && <p className="text-[var(--muted)]">{dict.journal.empty}</p>}

      {entries.map((e) => (
        <Card key={e.id}>
          <div className="flex flex-col gap-2">
            {e.deleted ? (
              <p className="text-[var(--muted)] italic">{dict.journal.deleted}</p>
            ) : (
              <>
                {editing === e.id ? (
                  <>
                    <textarea
                      value={draft}
                      onChange={(ev) => setDraft(ev.target.value)}
                      rows={3}
                      className="w-full resize-none rounded-[var(--radius-cute)] bg-[var(--bg)] p-3 outline-none"
                    />
                    <div className="flex gap-2">
                      <Button onClick={() => saveEdit(e.id)} loading={busy}>
                        {dict.journal.save}
                      </Button>
                      <Button variant="ghost" onClick={() => setEditing(null)}>
                        {dict.journal.cancel}
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    {e.body && <p className="whitespace-pre-wrap">{e.body}</p>}
                    {e.photoId && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={`/api/photos/${e.photoId}?size=thumb`}
                        alt=""
                        className="max-w-full rounded-[var(--radius-cute)]"
                      />
                    )}
                  </>
                )}
              </>
            )}

            <div className="flex items-center gap-3 text-xs text-[var(--muted)]">
              <span>{formatDate(new Date(e.createdAt), locale)}</span>
              {e.edited && !e.deleted && <span>{dict.journal.edited}</span>}
              {!e.deleted && e.authorUserId === meId && editing !== e.id && (
                <span className="ms-auto flex gap-3">
                  {!e.photoId && (
                    <button
                      onClick={() => {
                        setEditing(e.id)
                        setDraft(e.body ?? '')
                      }}
                    >
                      {dict.journal.edit}
                    </button>
                  )}
                  <button onClick={() => remove(e.id)}>{dict.journal.delete}</button>
                </span>
              )}
            </div>
          </div>
        </Card>
      ))}

      {hasMore && (
        <Button variant="ghost" onClick={showMore} loading={busy}>
          {dict.journal.showMore}
        </Button>
      )}
    </div>
  )
}
