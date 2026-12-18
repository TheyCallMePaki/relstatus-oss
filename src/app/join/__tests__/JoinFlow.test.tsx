import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { JoinFlow } from '../[token]/JoinFlow'
import { fa } from '@/i18n/fa'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))

beforeEach(() => {
  push.mockClear()
  global.fetch = vi.fn()
})
afterEach(() => {
  vi.restoreAllMocks()
})

function mockFetchOnce(body: unknown) {
  ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
    ok: true,
    json: async () => body,
  })
}

describe('JoinFlow', () => {
  it('asks which gender they are', () => {
    render(<JoinFlow dict={fa} token="abc" />)
    expect(screen.getByText(fa.invite.pickGender)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: fa.invite.female })).toBeInTheDocument()
  })

  it('joins and goes to the panel', async () => {
    render(<JoinFlow dict={fa} token="abc" />)
    mockFetchOnce({ ok: true, panelId: 'p1' })
    fireEvent.click(screen.getByRole('button', { name: fa.invite.female }))
    fireEvent.click(screen.getByRole('button', { name: fa.invite.join }))
    await waitFor(() => expect(push).toHaveBeenCalledWith('/p/p1'))
  })

  it('shows why a bad link failed', async () => {
    render(<JoinFlow dict={fa} token="abc" />)
    mockFetchOnce({ ok: false, error: 'expired' })
    fireEvent.click(screen.getByRole('button', { name: fa.invite.male }))
    fireEvent.click(screen.getByRole('button', { name: fa.invite.join }))
    await waitFor(() => expect(screen.getByText(fa.invite.expired)).toBeInTheDocument())
  })

  it('will not submit before a gender is picked', () => {
    render(<JoinFlow dict={fa} token="abc" />)
    fireEvent.click(screen.getByRole('button', { name: fa.invite.join }))
    expect(global.fetch).not.toHaveBeenCalled()
  })
})
