import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/current-user'
import { getDictionary, resolveLocale } from '@/i18n'
import { JoinFlow } from './JoinFlow'

export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const me = await getCurrentUser()
  if (!me) redirect(`/login?next=${encodeURIComponent(`/join/${token}`)}`)

  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center px-5">
      <div className="w-full">
        <JoinFlow dict={getDictionary(resolveLocale(me.locale))} token={token} />
      </div>
    </main>
  )
}
