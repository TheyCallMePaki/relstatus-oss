import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { getDb } from '@/db'
import { getCurrentUser } from '@/lib/current-user'
import { isAdminPhone } from '@/lib/admin'
import { listPendingPayments } from '@/lib/card-payment'
import { formatDate, formatToman } from '@/lib/format'
import { getDictionary, resolveLocale } from '@/i18n'
import { PaymentQueue, type QueueRow } from './PaymentQueue'

export default async function AdminPage() {
  const me = await getCurrentUser()
  if (!me) redirect('/login')
  // Not a 403 — someone who is not an admin should not learn this page exists.
  if (!isAdminPhone(me.phone)) notFound()

  const locale = resolveLocale(me.locale)
  const dict = getDictionary(locale)
  const pending = await listPendingPayments(getDb())

  const labels: Record<string, string> = {
    '1mo': dict.billing.plan1mo,
    '3mo': dict.billing.plan3mo,
  }
  const rows: QueueRow[] = pending.map((p) => ({
    id: p.id,
    who: p.nickname ?? p.phone,
    plan: labels[p.plan] ?? p.plan,
    amount: formatToman(p.amountToman),
    reference: p.proofReference,
    submittedAt: formatDate(p.createdAt, locale),
  }))

  return (
    <main className="mx-auto max-w-2xl px-5 py-10">
      <h1 className="text-2xl">{dict.admin.title}</h1>
      <h2 className="mb-5 mt-6 text-lg">{dict.admin.pendingPayments}</h2>
      <PaymentQueue dict={dict} rows={rows} />
      <Link href="/panels" className="mt-8 block text-sm text-[var(--muted)]">
        ←
      </Link>
    </main>
  )
}
