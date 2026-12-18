'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { interpolate, type Dictionary } from '@/i18n'
import type { PaymentMethod } from '@/lib/payment-methods'

export type PlanView = { id: '1mo' | '3mo'; label: string; price: string }
export type Notice = { kind: 'ok' | 'error'; text: string }

export function SubscriptionPanel({
  dict,
  plans,
  expiresAt,
  methods,
  card,
  pending,
  rejection,
  notice,
}: {
  dict: Dictionary
  plans: PlanView[]
  /** Already formatted on the server, so client and server agree on the string. */
  expiresAt: string | null
  methods: PaymentMethod[]
  card: { number: string; holder: string } | null
  /** True while a card-to-card submission is waiting for a decision. */
  pending: boolean
  /** The reason the last submission was turned down, if it was. */
  rejection: string | null
  notice: Notice | null
}) {
  const router = useRouter()
  const [code, setCode] = useState('')
  const [reference, setReference] = useState('')
  const [plan, setPlan] = useState<PlanView['id']>(plans[0]?.id ?? '1mo')
  const [busy, setBusy] = useState<string | null>(null)
  const [result, setResult] = useState<Notice | null>(notice)

  const paymentsLive = methods.length > 0
  const zarinpalLive = methods.includes('zarinpal')
  const cardLive = methods.includes('card_to_card') && card !== null

  function errorText(error: unknown): string {
    const errors = dict.billing.errors as Record<string, string>
    return (typeof error === 'string' && errors[error]) || errors.generic
  }

  async function buy(planId: PlanView['id']) {
    setBusy(planId)
    setResult(null)
    const res = await fetch('/api/billing/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan: planId }),
    })
    const data = await res.json()
    setBusy(null)
    if (!data.ok) return setResult({ kind: 'error', text: errorText(data.error) })
    window.location.href = data.url
  }

  async function submitTransfer() {
    setBusy('transfer')
    setResult(null)
    const res = await fetch('/api/billing/card-transfer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan, reference: reference.trim() }),
    })
    const data = await res.json()
    setBusy(null)
    if (!data.ok) return setResult({ kind: 'error', text: errorText(data.error) })

    setReference('')
    setResult({ kind: 'ok', text: dict.billing.transferSubmitted })
    router.refresh()
  }

  async function redeem() {
    if (!code.trim()) return
    setBusy('code')
    setResult(null)
    const res = await fetch('/api/billing/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: code.trim() }),
    })
    const data = await res.json()
    setBusy(null)
    if (!data.ok) return setResult({ kind: 'error', text: errorText(data.error) })

    setCode('')
    setResult({
      kind: 'ok',
      text: interpolate(dict.billing.redeemed, { months: String(data.months) }),
    })
    router.refresh()
  }

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl">{dict.billing.title}</h1>

      <Card>
        <p>
          {expiresAt
            ? interpolate(dict.billing.activeUntil, { date: expiresAt })
            : dict.billing.inactive}
        </p>
        <p className="mt-2 text-sm text-[var(--muted)]">{dict.billing.perPerson}</p>
      </Card>

      {result && (
        <p className={result.kind === 'ok' ? 'text-[var(--accent-deep)]' : 'text-red-500'}>
          {result.text}
        </p>
      )}

      {rejection && (
        <p className="text-sm text-red-500">
          {interpolate(dict.billing.transferRejected, { reason: rejection })}
        </p>
      )}

      {/* Plans stay visible during the beta — people should see what it will cost. */}
      {!paymentsLive && <p className="text-sm text-[var(--muted)]">{dict.billing.betaNotice}</p>}

      <p className="text-sm text-[var(--muted)]">{dict.billing.investNote}</p>

      {plans.map((p) => (
        <Card key={p.id}>
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-lg">{p.label}</span>
              <span className="text-sm text-[var(--muted)]">
                {interpolate(dict.billing.price, { toman: p.price })}
              </span>
            </div>
            <Button onClick={() => buy(p.id)} loading={busy === p.id} disabled={!zarinpalLive}>
              {dict.billing.buy}
            </Button>
          </div>
        </Card>
      ))}

      {cardLive && (
        <Card>
          <div className="flex flex-col gap-4">
            <span className="text-lg">{dict.billing.methodCardToCard}</span>
            <p className="text-sm text-[var(--muted)]">{dict.billing.cardTransferHint}</p>

            <div className="flex flex-col gap-1 text-sm">
              <span className="text-[var(--muted)]">{dict.billing.cardNumber}</span>
              <span className="text-lg tracking-widest">{card.number}</span>
              <span className="text-[var(--muted)]">{dict.billing.cardHolder}</span>
              <span>{card.holder}</span>
            </div>

            {pending ? (
              <p className="text-sm">{dict.billing.transferPending}</p>
            ) : (
              <>
                <div className="flex gap-3">
                  {plans.map((p) => (
                    <Button
                      key={p.id}
                      variant={plan === p.id ? 'primary' : 'ghost'}
                      onClick={() => setPlan(p.id)}
                    >
                      {p.label}
                    </Button>
                  ))}
                </div>
                <Input
                  label={dict.billing.referenceLabel}
                  value={reference}
                  onChange={setReference}
                  placeholder={dict.billing.referencePlaceholder}
                  inputMode="numeric"
                />
                <Button onClick={submitTransfer} loading={busy === 'transfer'}>
                  {dict.billing.submitTransfer}
                </Button>
              </>
            )}
          </div>
        </Card>
      )}

      <Card>
        <div className="flex flex-col gap-4">
          <span className="text-sm text-[var(--muted)]">{dict.billing.haveCode}</span>
          <Input
            label={dict.billing.codeLabel}
            value={code}
            onChange={setCode}
            placeholder={dict.billing.codePlaceholder}
          />
          <Button onClick={redeem} loading={busy === 'code'} variant="ghost">
            {dict.billing.redeem}
          </Button>
        </div>
      </Card>
    </div>
  )
}
