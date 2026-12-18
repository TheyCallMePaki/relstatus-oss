import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getDb } from '@/db'
import { getCurrentUser } from '@/lib/current-user'
import { getPanel } from '@/lib/panel-service'
import { getPanelAccess } from '@/lib/entitlement'
import { getPanelSignals, getDashboard } from '@/lib/activity'
import { getDictionary, resolveLocale } from '@/i18n'
import { listEntries } from '@/lib/journal-service'
import { listMonth } from '@/lib/calendar-service'
import { getAvatar } from '@/lib/avatar'
import { listCycle } from '@/lib/cycle-service'
import { PanelSections } from './PanelSections'
import { Journal } from './Journal'
import { Calendar, currentJalaliMonth } from './Calendar'
import { TogetherTimer, SetStartDate } from './TogetherTimer'
import { AvatarPicker } from './AvatarPicker'
import { Dashboard } from './Dashboard'
import { Cycle } from './Cycle'
import { BirthdayField } from './BirthdayField'

/**
 * Panel dashboard. The journal, calendar and cycle themselves land in Phase 3;
 * what exists now is the frame and the entitlement decision for each section.
 *
 * There is no locked variant of this page. Everyone who is a member gets the
 * whole structure — the content is what a subscription buys, and the server
 * simply does not send what it must not.
 */
export default async function PanelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const me = await getCurrentUser()
  if (!me) redirect('/login')

  const db = getDb()
  const dict = getDictionary(resolveLocale(me.locale))

  const access = await getPanelAccess(db, id, me.id)
  if (!access) redirect('/panels')

  const panel = await getPanel(db, id, me.id)
  if (!panel) redirect('/panels')

  const signals = await getPanelSignals(db, id, me.id)

  // The journal's first page is fetched here, on the server, and only when the
  // section is live. An unentitled member's entries are never read, so there
  // is nothing for the client to accidentally reveal.
  const journal =
    access.sections.journal === 'live'
      ? await listEntries(db, { panelId: id, userId: me.id })
      : null

  // The calendar is free to view, so this is fetched for every member — the
  // subscription only decides whether the composer renders.
  const { jy, jm } = currentJalaliMonth()
  const month = await listMonth(db, { panelId: id, userId: me.id, jy, jm })

  // Avatars are free forever, and this one is mine — read by session id, so
  // there is no panel-scoped question to answer here at all.
  const myAvatar = await getAvatar(db, me.id)

  // One aggregate over what 3a and 3b already built. It withholds the latest
  // journal entry itself when the section is not live, so the dashboard cannot
  // leak what the sections below it carefully hold back.
  const dashboard = await getDashboard(db, id, me.id)

  // listCycle answers the entitlement question itself: an unentitled member
  // gets `visible: false` with no dates in it, so there is nothing here for the
  // client to leak. Gender comes off the membership row, where it was chosen.
  const cycle = await listCycle(db, { panelId: id, userId: me.id })
  const myMembership = panel.members.find(
    (m: { userId: string; gender: string }) => m.userId === me.id,
  )

  return (
    <main className="mx-auto max-w-md px-5 py-10">
      <h1 className="text-2xl">{panel.name ?? '—'}</h1>
      {panel.members.length < 2 && (
        <p className="mt-2 text-[var(--muted)]">{dict.panels.waitingForPartner}</p>
      )}
      {panel.status === 'complicated' && (
        <p className="mt-2 text-[var(--muted)]">{dict.panels.goComplicated}</p>
      )}

      {panel.startedDatingAt ? (
        <TogetherTimer dict={dict} since={panel.startedDatingAt} />
      ) : (
        <SetStartDate dict={dict} panelId={id} />
      )}

      {dashboard && (
        <div className="mt-6">
          <Dashboard dict={dict} data={dashboard} locale={resolveLocale(me.locale)} />
        </div>
      )}

      <PanelSections
        dict={dict}
        sections={access.sections}
        counts={signals?.counts ?? { memories: 0 }}
        partnerName={signals?.partnerName ?? null}
        slots={{
          journal: journal ? (
            <Journal
              dict={dict}
              panelId={id}
              meId={me.id}
              canWrite={access.canWrite}
              initial={journal}
              locale={resolveLocale(me.locale)}
            />
          ) : undefined,
          calendar: (
            <Calendar
              dict={dict}
              panelId={id}
              canWrite={access.canWrite}
              initialYear={jy}
              initialMonth={jm}
              initial={month}
              panelStartedAt={panel.createdAt}
            />
          ),
          // Your face and your birthday in one block: this is the profile, and
          // the birthday is the only thing that ever writes `users.birthDate`,
          // which is what the calendar derives birthdays from.
          avatars: (
            <div className="flex flex-col gap-6">
              <AvatarPicker dict={dict} initial={myAvatar} />
              <BirthdayField
                dict={dict}
                birthDate={me.birthDate ?? null}
                locale={resolveLocale(me.locale)}
              />
            </div>
          ),
          cycle: cycle ? (
            <Cycle
              dict={dict}
              panelId={id}
              meId={me.id}
              isFemale={myMembership?.gender === 'female'}
              canWrite={access.canWrite}
              cycle={cycle}
              locale={resolveLocale(me.locale)}
            />
          ) : undefined,
        }}
      />

      <Link href="/panels" className="mt-6 block text-sm text-[var(--muted)]">
        ←
      </Link>
    </main>
  )
}
