'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import type { Dictionary } from '@/i18n'

export function CreatePanel({ dict }: { dict: Dictionary }) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function create() {
    setLoading(true)
    setError(null)
    const res = await fetch('/api/panels', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name.trim() || null }),
    })
    const data = await res.json()
    setLoading(false)
    if (!data.ok) return setError(dict.errors.generic)
    router.push(`/p/${data.id}`)
  }

  return (
    <Card>
      <div className="flex flex-col gap-5">
        <h1 className="text-2xl">{dict.panels.createTitle}</h1>
        <Input
          label={dict.panels.nameLabel}
          value={name}
          onChange={setName}
          placeholder={dict.panels.namePlaceholder}
          error={error ?? undefined}
        />
        <Button onClick={create} loading={loading}>
          {dict.panels.create}
        </Button>
      </div>
    </Card>
  )
}
