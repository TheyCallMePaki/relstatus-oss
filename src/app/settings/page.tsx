import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getCurrentUser } from '@/lib/current-user'
import { getDictionary, resolveLocale } from '@/i18n'
import { resolveThemePreference } from '@/lib/theme'
import { SettingsPanel } from './SettingsPanel'

/**
 * The settings screen. The API has existed since Phase 1; this is the screen it
 * was always waiting for.
 */
export default async function SettingsPage() {
  const me = await getCurrentUser()
  if (!me) redirect('/login')

  const locale = resolveLocale(me.locale)
  const dict = getDictionary(locale)

  return (
    <main className="mx-auto max-w-md px-5 py-10">
      <SettingsPanel
        dict={dict}
        locale={locale}
        theme={resolveThemePreference(me.theme)}
        soundMuted={me.soundMuted}
      />
      <Link href="/panels" className="mt-8 block text-center text-sm text-[var(--muted)]">
        ←
      </Link>
    </main>
  )
}
