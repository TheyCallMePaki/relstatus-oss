import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getDb } from '@/db'
import { getCurrentUser } from '@/lib/current-user'
import { listArchives } from '@/lib/panel-service'
import { getDictionary, resolveLocale } from '@/i18n'
import { ArchiveList, type ArchivedPanel } from './ArchiveList'

export default async function ArchivePage() {
  const me = await getCurrentUser()
  if (!me) redirect('/login')

  const dict = getDictionary(resolveLocale(me.locale))
  const archives = (await listArchives(getDb(), me.id)) as ArchivedPanel[]

  return (
    <main className="mx-auto max-w-md px-5 py-10">
      <h1 className="text-2xl">{dict.panels.archive}</h1>
      <p className="mt-2 text-sm text-[var(--muted)]">{dict.panels.archiveNote}</p>

      <div className="mt-6">
        <ArchiveList dict={dict} panels={archives} />
      </div>

      <Link href="/panels" className="mt-6 block text-sm text-[var(--muted)]">
        ←
      </Link>
    </main>
  )
}
