import type { ReactNode } from 'react'

export function Card({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-[var(--radius-cute)] bg-[var(--surface)] p-6 shadow-[0_8px_30px_rgba(0,0,0,0.06)]">
      {children}
    </div>
  )
}
