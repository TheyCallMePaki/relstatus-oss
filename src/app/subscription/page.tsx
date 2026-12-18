import { redirect } from 'next/navigation'
import Link from 'next/link'
import { and, desc, eq } from 'drizzle-orm'
import { getDb } from '@/db'
import { payments } from '@/db/schema'
import { getCurrentUser } from '@/lib/current-user'
import { PLANS, getEntitlement, type PlanId } from '@/lib/billing-service'
import { enabledMethods } from '@/lib/payment-methods'
import { formatDate, formatToman } from '@/lib/format'
import { getDictionary, resolveLocale } from '@/i18n'
import { SubscriptionPanel, type Notice, type PlanView } from './SubscriptionPanel'

type Search = Record<string, string | string[] | undefined>

/** Where the ZarinPal callback lands, so it has to explain what happened. */
export default async function SubscriptionPage({
  searchParams,
}: {
  searchParams: Promise<Search>
}) {
  const me = await getCurrentUser()
  if (!me) redirect('/login')

  const locale = resolveLocale(me.locale)
  const dict = getDictionary(locale)
  const db = getDb()
  const entitlement = await getEntitlement(db, me.id)
  const params = await searchParams

  // The last card-to-card attempt is what the screen has to explain: still
  // being checked, or turned down and why.
  const [latest] = await db
    .select()
    .from(payments)
    .where(and(eq(payments.userId, me.id), eq(payments.method, 'card_to_card')))
    .orderBy(desc(payments.createdAt))
    .limit(1)

  const labels: Record<PlanId, string> = {
    '1mo': dict.billing.plan1mo,
    '3mo': dict.billing.plan3mo,
  }
  const plans: PlanView[] = (Object.keys(PLANS) as PlanId[]).map((id) => ({
    id,
    label: labels[id],
    price: formatToman(PLANS[id].toman),
  }))

  const error = typeof params.error === 'string' ? params.error : null
  const errors = dict.billing.errors as Record<string, string>
  let notice: Notice | null = null
  if (params.ok === '1') notice = { kind: 'ok', text: dict.billing.paid }
  else if (error) notice = { kind: 'error', text: errors[error] ?? errors.generic }

  const number = process.env.CARD_TO_CARD_NUMBER
  const holder = process.env.CARD_TO_CARD_HOLDER

  return (
    <main className="mx-auto max-w-md px-5 py-10">
      <SubscriptionPanel
        dict={dict}
        plans={plans}
        expiresAt={entitlement.expiresAt ? formatDate(entitlement.expiresAt, locale) : null}
        methods={enabledMethods()}
        card={number && holder ? { number, holder } : null}
        pending={latest?.status === 'pending'}
        rejection={latest?.status === 'rejected' ? (latest.rejectionReason ?? null) : null}
        notice={notice}
      />
      <Link href="/panels" className="mt-6 block text-sm text-[var(--muted)]">
        ←
      </Link>
    </main>
  )
}
