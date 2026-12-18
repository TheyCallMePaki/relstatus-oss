import { redirect } from 'next/navigation'
import { getDb } from '@/db'
import { getCurrentUser } from '@/lib/current-user'
import { listPanels } from '@/lib/panel-service'
import { getDictionary, resolveLocale } from '@/i18n'
import { PanelsList, type PanelSummary } from './PanelsList'

export default async function PanelsPage() {
  const me = await getCurrentUser()
  if (!me) redirect('/login')

  const dict = getDictionary(resolveLocale(me.locale))
  const panels = (await listPanels(getDb(), me.id)) as PanelSummary[]

  return (
    <main className="mx-auto max-w-md px-5 py-10">
      <PanelsList dict={dict} panels={panels} name={me.nickname ?? ''} />
    </main>
  )
}
