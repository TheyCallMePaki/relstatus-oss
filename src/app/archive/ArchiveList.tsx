'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import type { Dictionary } from '@/i18n'

export type ArchivedPanel = { id: string; name: string | null }

/**
 * The archive, with its delete button finally attached to the route that was
 * built for it in 2a.
 *
 * The confirm step is not decoration: a panel is only really gone once **both**
 * partners have deleted it, so this is the half of an irreversible thing that
 * cannot be taken back. The warning comes before the request, never after.
 *
 * A refusal leaves the panel on screen. Removing it would claim something
 * happened that did not.
 */
export function ArchiveList({
  dict,
  panels,
}: {
  dict: Dictionary
  panels: ArchivedPanel[]
}) {
  const [list, setList] = useState(panels)
  const [asking, setAsking] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // These are the codes `deleteArchive` can answer with, and `invite` is where
  // that family of panel messages already lives.
  const messages = dict.invite as unknown as Record<string, string>

  async function remove(id: string) {
    setBusy(true)
    setError(null)
    const res = await fetch(`/api/archive/${id}`, { method: 'DELETE' })
    const data = await res.json().catch(() => ({ ok: false, error: 'generic' }))
    setBusy(false)
    setAsking(null)

    if (!data.ok) return setError(messages[data.error] ?? dict.errors.generic)
    setList((current) => current.filter((p) => p.id !== id))
  }

  if (list.length === 0) {
    return <p className="text-[var(--muted)]">{dict.panels.archiveEmpty}</p>
  }

  return (
    <div className="flex flex-col gap-4">
      {error && <p className="text-sm text-[var(--accent)]">{error}</p>}

      {list.map((panel) => (
        <Card key={panel.id}>
          <div className="flex flex-col gap-3">
            <span className="text-lg">{panel.name ?? '—'}</span>

            {asking === panel.id ? (
              <>
                <p className="text-sm text-[var(--muted)]">{dict.panels.deleteArchiveWarning}</p>
                <div className="flex gap-2">
                  <Button onClick={() => remove(panel.id)} loading={busy}>
                    {dict.panels.deleteArchiveConfirm}
                  </Button>
                  <Button variant="ghost" onClick={() => setAsking(null)}>
                    {dict.panels.keepArchive}
                  </Button>
                </div>
              </>
            ) : (
              <div className="self-start">
                <Button variant="ghost" onClick={() => setAsking(panel.id)}>
                  {dict.panels.deleteArchive}
                </Button>
              </div>
            )}
          </div>
        </Card>
      ))}
    </div>
  )
}
