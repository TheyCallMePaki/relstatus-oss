import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { PanelsList } from '../PanelsList'
import { fa } from '@/i18n/fa'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

describe('PanelsList', () => {
  it('shows the empty state when there are no panels', () => {
    render(<PanelsList dict={fa} panels={[]} name="سارا" />)
    expect(screen.getByText(fa.panels.empty)).toBeInTheDocument()
  })

  it('greets the user by name', () => {
    render(<PanelsList dict={fa} panels={[]} name="سارا" />)
    expect(screen.getByText('سلام سارا جان')).toBeInTheDocument()
  })

  it('links to the subscription screen', () => {
    render(<PanelsList dict={fa} panels={[]} name="سارا" />)
    expect(screen.getByRole('link', { name: fa.billing.title })).toHaveAttribute(
      'href',
      '/subscription',
    )
  })

  it('lists panels by name and marks a paused one', () => {
    render(
      <PanelsList
        dict={fa}
        name="سارا"
        panels={[
          { id: '1', name: 'ما دوتا', status: 'active' },
          { id: '2', name: 'قدیمی', status: 'complicated' },
        ]}
      />,
    )
    expect(screen.getByText('ما دوتا')).toBeInTheDocument()
    expect(screen.getByText('قدیمی')).toBeInTheDocument()
    expect(screen.getByText(fa.panels.waitingHold)).toBeInTheDocument()
  })
})
