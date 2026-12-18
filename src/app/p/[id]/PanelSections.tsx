import type { ReactNode } from 'react'
import { Card } from '@/components/ui/Card'
import { interpolate, type Dictionary } from '@/i18n'
import { SECTIONS, type Section, type SectionState } from '@/lib/entitlement'

/**
 * Every section renders for every member. What changes is whether the content
 * came down the wire at all.
 *
 * `blurred` gets counts and shapes — the server never sends the words, so no
 * devtools tab and no screenshot can recover them. `grey` gets nothing, not
 * even a count: the cycle is the most private surface in the product.
 */
export function PanelSections({
  dict,
  sections,
  counts,
  partnerName,
  slots,
}: {
  dict: Dictionary
  sections: Record<Section, SectionState>
  counts: { memories: number }
  partnerName: string | null
  /**
   * A live section can hand in its own contents. Sections without a slot are
   * still only frames — they arrive in 3b and 3c.
   */
  slots?: Partial<Record<Section, ReactNode>>
}) {
  const names = dict.sections as unknown as Record<Section, string>

  return (
    <div className="mt-6 flex flex-col gap-4">
      {partnerName && counts.memories > 0 && (
        <p className="text-sm text-[var(--muted)]">
          {interpolate(dict.billing.signalMemories, {
            name: partnerName,
            count: String(counts.memories),
          })}
        </p>
      )}

      {SECTIONS.map((section) => {
        const state = sections[section]
        return (
          <Card key={section}>
            <div data-testid={`section-${section}`} className="flex flex-col gap-3">
              <span className="text-lg">{names[section]}</span>

              {state === 'blurred' && (
                <>
                  <span className="text-sm text-[var(--muted)]">
                    {counts.memories > 0
                      ? interpolate(dict.sections.blurredEntries, {
                          count: String(counts.memories),
                        })
                      : dict.sections.blurredEmpty}
                  </span>
                  {/* Shapes, not text. Nothing here came from the database. */}
                  <div aria-hidden className="flex flex-col gap-2">
                    <div className="h-3 w-4/5 rounded-full bg-[var(--accent-soft)] blur-[2px]" />
                    <div className="h-3 w-3/5 rounded-full bg-[var(--accent-soft)] blur-[2px]" />
                    <div className="h-3 w-2/3 rounded-full bg-[var(--accent-soft)] blur-[2px]" />
                  </div>
                </>
              )}

              {state === 'grey' && (
                <div aria-hidden className="h-16 rounded-[var(--radius-cute)] bg-[var(--border)]" />
              )}

              {state === 'live' && slots?.[section]}

              {state !== 'live' && (
                <p className="text-sm text-[var(--muted)]">{dict.billing.needsSubscription}</p>
              )}
            </div>
          </Card>
        )
      })}
    </div>
  )
}
