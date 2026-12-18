import { Avatar } from '@/components/Avatar'
import { Card } from '@/components/ui/Card'
import { interpolate, type Dictionary, type Locale } from '@/i18n'
import { formatDate } from '@/lib/format'
import type { Dashboard as DashboardData } from '@/lib/activity'

/**
 * The panel in one screen: both faces, what is coming, and the last thing
 * somebody wrote.
 *
 * Days together are deliberately **not** here — the live counter above this
 * card already says it, and the same number twice on one screen reads as a bug.
 * The aggregate still carries `daysTogether` for the places that want the plain
 * one-line version.
 *
 * A server component, so dates are formatted here and travel as strings. It
 * renders whatever the aggregate sent and withholds nothing on its own: when
 * `latestEntry` is null but the count is not, that is a member who has not
 * subscribed, and the words were never read from the database at all.
 */
export function Dashboard({
  dict,
  data,
  locale,
}: {
  dict: Dictionary
  data: DashboardData
  locale: Locale
}) {
  const author = (userId: string) =>
    data.people.find((p) => p.userId === userId)?.nickname ?? null

  return (
    <Card>
      <div className="flex flex-col gap-5">
        <div className="flex items-end gap-4">
          {data.people.map((person) => (
            <div key={person.userId} className="flex flex-col items-center gap-1">
              <Avatar avatar={person.avatar} size={72} label={person.nickname ?? undefined} />
              <span className="text-sm">{person.nickname ?? '—'}</span>
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-sm text-[var(--muted)]">{dict.dashboard.nextPlan}</span>
          {data.nextPlan ? (
            <>
              <span>{data.nextPlan.title}</span>
              <span className="text-sm text-[var(--muted)]">
                {formatDate(data.nextPlan.at, locale)}
              </span>
            </>
          ) : (
            <span className="text-[var(--muted)]">{dict.dashboard.noPlans}</span>
          )}
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-sm text-[var(--muted)]">{dict.dashboard.latest}</span>
          {data.latestEntry ? (
            <>
              {/* Two lines at most: this is a glance, the journal is the read. */}
              <span className="line-clamp-2">{data.latestEntry.body}</span>
              <span className="text-sm text-[var(--muted)]">
                {author(data.latestEntry.authorUserId) ?? ''}{' '}
                {formatDate(data.latestEntry.createdAt, locale)}
              </span>
            </>
          ) : data.memories > 0 ? (
            <>
              <span className="text-[var(--muted)]">
                {interpolate(dict.sections.blurredEntries, { count: String(data.memories) })}
              </span>
              <span className="text-sm text-[var(--muted)]">{dict.billing.needsSubscription}</span>
            </>
          ) : (
            // Nothing written yet is not the same as nothing you may read, and
            // it must not wear the locked look.
            <span className="text-[var(--muted)]">{dict.dashboard.noMemories}</span>
          )}
        </div>
      </div>
    </Card>
  )
}
