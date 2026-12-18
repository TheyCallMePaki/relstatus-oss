import { Suspense } from 'react'
import { cookies } from 'next/headers'
import { LOCALE_COOKIE, getDictionary, resolveLocale } from '@/i18n'
import { LoginFlow } from './LoginFlow'

export default async function LoginPage() {
  const locale = resolveLocale((await cookies()).get(LOCALE_COOKIE)?.value)
  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center px-5">
      <div className="w-full">
        {/* LoginFlow reads ?next= via useSearchParams, which Next requires
            to sit inside a Suspense boundary. */}
        <Suspense>
          <LoginFlow dict={getDictionary(locale)} />
        </Suspense>
      </div>
    </main>
  )
}
