import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/current-user'
import { getDictionary, resolveLocale } from '@/i18n'
import { CreatePanel } from './CreatePanel'

export default async function NewPanelPage() {
  const me = await getCurrentUser()
  if (!me) redirect('/login')

  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center px-5">
      <div className="w-full">
        <CreatePanel dict={getDictionary(resolveLocale(me.locale))} />
      </div>
    </main>
  )
}
