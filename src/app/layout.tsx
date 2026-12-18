import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { LOCALE_COOKIE, dirFor, resolveLocale } from '@/i18n'
import { THEME_COOKIE, resolveTheme, resolveThemePreference } from '@/lib/theme'
import './globals.css'

export const metadata: Metadata = {
  title: 'RelStatus',
  description: 'همه‌چیزِ رابطه‌تون، یک‌جا',
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies()
  const locale = resolveLocale(jar.get(LOCALE_COOKIE)?.value)
  const pref = resolveThemePreference(jar.get(THEME_COOKIE)?.value)
  const theme = resolveTheme(pref, new Date().getHours())

  return (
    <html lang={locale} dir={dirFor(locale)} data-theme={theme} className="h-full antialiased">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  )
}
