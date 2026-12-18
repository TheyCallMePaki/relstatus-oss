'use client'

import { useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { OtpInput } from '@/components/ui/OtpInput'
import { Card } from '@/components/ui/Card'
import type { Dictionary } from '@/i18n'

type Step = 'phone' | 'code' | 'profile'

export function LoginFlow({ dict }: { dict: Dictionary }) {
  const router = useRouter()
  const params = useSearchParams()
  const next = params?.get('next') ?? '/panels'
  const [step, setStep] = useState<Step>('phone')
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [nickname, setNickname] = useState('')
  const [gender, setGender] = useState<'female' | 'male' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  function messageFor(key: string): string {
    return (dict.errors as Record<string, string>)[key] ?? dict.errors.generic
  }

  async function post(url: string, body: unknown) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    return res.json()
  }

  async function sendCode() {
    setLoading(true)
    setError(null)
    const data = await post('/api/auth/request-otp', { phone })
    setLoading(false)
    if (!data.ok) return setError(messageFor(data.error))
    setStep('code')
  }

  async function submitCode() {
    setLoading(true)
    setError(null)
    const data = await post('/api/auth/verify-otp', { phone, code })
    setLoading(false)
    if (!data.ok) return setError(messageFor(data.error))
    if (data.isNew) setStep('profile')
    else router.push(next)
  }

  async function saveProfile() {
    if (!gender) return setError(dict.errors.invalid_gender)
    setLoading(true)
    setError(null)
    const data = await post('/api/auth/complete-profile', { nickname, gender })
    setLoading(false)
    if (!data.ok) return setError(messageFor(data.error))
    router.push(next)
  }

  return (
    <Card>
      {step === 'phone' && (
        <div className="flex flex-col gap-5">
          <h1 className="text-2xl">{dict.auth.welcome}</h1>
          <Input
            label={dict.auth.phoneLabel}
            value={phone}
            onChange={setPhone}
            inputMode="tel"
            placeholder={dict.auth.phonePlaceholder}
            error={error ?? undefined}
          />
          <Button onClick={sendCode} loading={loading}>
            {dict.auth.sendCode}
          </Button>
        </div>
      )}

      {step === 'code' && (
        <div className="flex flex-col gap-5">
          <h1 className="text-2xl">{dict.auth.codeTitle}</h1>
          <p className="text-sm text-[var(--muted)]">{dict.auth.codeHint}</p>
          <OtpInput value={code} onChange={setCode} />
          {error && <span className="text-sm text-red-500">{error}</span>}
          <Button onClick={submitCode} loading={loading}>
            {dict.auth.login}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setStep('phone')
              setCode('')
              setError(null)
            }}
          >
            {dict.auth.changePhone}
          </Button>
        </div>
      )}

      {step === 'profile' && (
        <div className="flex flex-col gap-5">
          <h1 className="text-2xl">{dict.auth.profileTitle}</h1>
          <Input label={dict.auth.nicknameLabel} value={nickname} onChange={setNickname} />
          <div className="flex gap-3">
            <Button
              variant={gender === 'female' ? 'primary' : 'ghost'}
              onClick={() => setGender('female')}
            >
              {dict.auth.female}
            </Button>
            <Button
              variant={gender === 'male' ? 'primary' : 'ghost'}
              onClick={() => setGender('male')}
            >
              {dict.auth.male}
            </Button>
          </div>
          {error && <span className="text-sm text-red-500">{error}</span>}
          <Button onClick={saveProfile} loading={loading}>
            {dict.auth.continue}
          </Button>
        </div>
      )}
    </Card>
  )
}
