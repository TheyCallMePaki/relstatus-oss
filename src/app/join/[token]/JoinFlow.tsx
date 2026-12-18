'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import type { Dictionary } from '@/i18n'

export function JoinFlow({ dict, token }: { dict: Dictionary; token: string }) {
  const router = useRouter()
  const [gender, setGender] = useState<'female' | 'male' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  function messageFor(key: string): string {
    return (dict.invite as Record<string, string>)[key] ?? dict.errors.generic
  }

  async function join() {
    if (!gender) {
      setError(dict.errors.invalid_gender)
      return
    }
    setLoading(true)
    setError(null)
    const res = await fetch(`/api/invites/${token}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gender }),
    })
    const data = await res.json()
    setLoading(false)
    if (!data.ok) return setError(messageFor(data.error))
    router.push(`/p/${data.panelId}`)
  }

  return (
    <Card>
      <div className="flex flex-col gap-5">
        <h1 className="text-2xl">{dict.invite.title}</h1>
        <p className="text-[var(--muted)]">{dict.invite.subtitle}</p>

        <p className="text-sm text-[var(--muted)]">{dict.invite.pickGender}</p>
        <div className="flex gap-3">
          <Button
            variant={gender === 'female' ? 'primary' : 'ghost'}
            onClick={() => setGender('female')}
          >
            {dict.invite.female}
          </Button>
          <Button
            variant={gender === 'male' ? 'primary' : 'ghost'}
            onClick={() => setGender('male')}
          >
            {dict.invite.male}
          </Button>
        </div>

        {error && <span className="text-sm text-red-500">{error}</span>}
        <Button onClick={join} loading={loading}>
          {dict.invite.join}
        </Button>
      </div>
    </Card>
  )
}
