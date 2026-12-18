'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import type { Dictionary } from '@/i18n'

export type QueueRow = {
  id: string
  who: string
  plan: string
  /** Formatted on the server — Latin digits, grouped. */
  amount: string
  reference: string | null
  submittedAt: string
}

export function PaymentQueue({ dict, rows }: { dict: Dictionary; rows: QueueRow[] }) {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [rejecting, setRejecting] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  function errorText(code: unknown): string {
    const errors = dict.admin.errors as Record<string, string>
    return (typeof code === 'string' && errors[code]) || errors.generic
  }

  async function send(id: string, body: Record<string, string>) {
    setBusy(id)
    setError(null)
    const res = await fetch(`/api/admin/payments/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await res.json()
    setBusy(null)
    if (!data.ok) return setError(errorText(data.error))
    setRejecting(null)
    setReason('')
    router.refresh()
  }

  if (rows.length === 0) {
    return <p className="text-[var(--muted)]">{dict.admin.empty}</p>
  }

  return (
    <div className="flex flex-col gap-4">
      {error && <p className="text-red-500">{error}</p>}

      {rows.map((row) => (
        <Card key={row.id}>
          <div className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-lg">{row.who}</span>
              <span className="text-sm text-[var(--muted)]">{row.submittedAt}</span>
            </div>

            <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
              <span>{row.plan}</span>
              <span>{row.amount}</span>
              <span className="text-[var(--muted)]">{row.reference ?? dict.admin.noReference}</span>
            </div>

            {rejecting === row.id ? (
              <div className="flex flex-col gap-3">
                <Input
                  label={dict.admin.rejectReason}
                  value={reason}
                  onChange={setReason}
                  placeholder={dict.admin.rejectReasonPlaceholder}
                />
                <Button
                  onClick={() => {
                    // Checked here as well as on the server, because the user
                    // reads this reason and a blank one is a dead end.
                    if (!reason.trim()) return setError(errorText('reason_required'))
                    send(row.id, { action: 'reject', reason: reason.trim() })
                  }}
                  loading={busy === row.id}
                >
                  {dict.admin.confirmReject}
                </Button>
              </div>
            ) : (
              <div className="flex gap-3">
                <Button onClick={() => send(row.id, { action: 'approve' })} loading={busy === row.id}>
                  {dict.admin.approve}
                </Button>
                <Button variant="ghost" onClick={() => setRejecting(row.id)}>
                  {dict.admin.reject}
                </Button>
              </div>
            )}
          </div>
        </Card>
      ))}
    </div>
  )
}
