'use client'

import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'ghost'
  loading?: boolean
  children: ReactNode
}

export function Button({ variant = 'primary', loading = false, children, ...rest }: Props) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-[var(--radius-cute)] px-6 py-3 ' +
    'font-medium transition active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100'
  const styles =
    variant === 'primary'
      ? 'bg-[var(--accent)] text-white shadow-[0_6px_0_0_var(--accent-deep)] hover:brightness-105'
      : 'bg-transparent text-[var(--muted)] hover:bg-[var(--accent-soft)]'

  return (
    <button className={`${base} ${styles}`} disabled={loading || rest.disabled} {...rest}>
      {loading ? '…' : children}
    </button>
  )
}
