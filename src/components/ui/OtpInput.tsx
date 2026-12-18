'use client'

import { toLatinDigits } from '@/lib/digits'

type Props = {
  value: string
  onChange: (value: string) => void
  length?: number
}

/**
 * Displays Latin digits always. Typing Persian (۱۲۳) or Arabic-Indic (١٢٣)
 * digits is accepted and converted on the way in, so a user switching
 * keyboards never gets rejected.
 */
export function OtpInput({ value, onChange, length = 6 }: Props) {
  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="one-time-code"
      dir="ltr"
      value={value}
      onChange={(e) => {
        onChange(toLatinDigits(e.target.value).replace(/\D/g, '').slice(0, length))
      }}
      className="w-full rounded-[var(--radius-cute)] border border-[var(--border)] bg-[var(--surface)]
        px-4 py-4 text-center text-2xl tracking-[0.5em] outline-none transition
        focus:border-[var(--accent)] focus:ring-4 focus:ring-[var(--accent-soft)]"
    />
  )
}
