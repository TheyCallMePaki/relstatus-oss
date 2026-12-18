'use client'

import Link from 'next/link'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { interpolate, type Dictionary } from '@/i18n'

export type PanelSummary = {
  id: string
  name: string | null
  status: 'active' | 'complicated' | 'archived'
}

export function PanelsList({
  dict,
  panels,
  name,
}: {
  dict: Dictionary
  panels: PanelSummary[]
  name: string
}) {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl">{interpolate(dict.panels.greeting, { name })}</h1>

      {panels.length === 0 && <p className="text-[var(--muted)]">{dict.panels.empty}</p>}

      {panels.map((panel) => (
        <Link key={panel.id} href={`/p/${panel.id}`}>
          <Card>
            <div className="flex items-center justify-between gap-3">
              <span className="text-lg">{panel.name ?? '—'}</span>
              {panel.status === 'complicated' && (
                <span className="text-xs text-[var(--muted)]">{dict.panels.waitingHold}</span>
              )}
            </div>
          </Card>
        </Link>
      ))}

      <Link href="/panels/new">
        <Button>{dict.panels.createTitle}</Button>
      </Link>

      <div className="flex justify-center gap-6 text-sm text-[var(--muted)]">
        <Link href="/archive">{dict.panels.archive}</Link>
        <Link href="/subscription">{dict.billing.title}</Link>
        <Link href="/settings">{dict.settings.title}</Link>
      </div>
    </div>
  )
}
