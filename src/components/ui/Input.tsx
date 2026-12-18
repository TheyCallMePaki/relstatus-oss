'use client'

import { useId } from 'react'

type Props = {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  type?: string
  placeholder?: string
  inputMode?: 'text' | 'numeric' | 'tel'
}

export function Input({
  label,
  value,
  onChange,
  error,
  type = 'text',
  placeholder,
  inputMode,
}: Props) {
  const id = useId()
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm text-[var(--muted)]">
        {label}
      </label>
      <input
        id={id}
        type={type}
        inputMode={inputMode}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={`rounded-[var(--radius-cute)] border bg-[var(--surface)] px-4 py-3 outline-none transition
          focus:border-[var(--accent)] focus:ring-4 focus:ring-[var(--accent-soft)]
          ${error ? 'border-red-400' : 'border-[var(--border)]'}`}
      />
      {error && <span className="text-sm text-red-500">{error}</span>}
    </div>
  )
}
