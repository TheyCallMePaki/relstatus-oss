import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { LoginFlow } from '../LoginFlow'
import { fa } from '@/i18n/fa'

const push = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(),
}))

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

function renderFlow() {
  return render(<LoginFlow dict={fa} />)
}

async function reachCodeStep() {
  mockFetchOnce({ ok: true })
  fireEvent.change(screen.getByLabelText(fa.auth.phoneLabel), {
    target: { value: '09121234567' },
  })
  fireEvent.click(screen.getByRole('button', { name: fa.auth.sendCode }))
  await waitFor(() => screen.getByRole('textbox'))
}

describe('LoginFlow', () => {
  it('starts by asking for the phone number', () => {
    renderFlow()
    expect(screen.getByLabelText(fa.auth.phoneLabel)).toBeInTheDocument()
  })

  it('moves to the code step after a successful request', async () => {
    renderFlow()
    await reachCodeStep()
    expect(screen.getByRole('button', { name: fa.auth.login })).toBeInTheDocument()
  })

  it('shows an error for an invalid phone', async () => {
    renderFlow()
    mockFetchOnce({ ok: false, error: 'invalid_phone' })
    fireEvent.change(screen.getByLabelText(fa.auth.phoneLabel), { target: { value: '123' } })
    fireEvent.click(screen.getByRole('button', { name: fa.auth.sendCode }))
    await waitFor(() =>
      expect(screen.getByText(fa.errors.invalid_phone)).toBeInTheDocument(),
    )
  })

  it('asks for nickname and gender when the user is new', async () => {
    renderFlow()
    await reachCodeStep()
    mockFetchOnce({ ok: true, isNew: true })
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '۱۲۳۴۵۶' } })
    fireEvent.click(screen.getByRole('button', { name: fa.auth.login }))
    await waitFor(() =>
      expect(screen.getByLabelText(fa.auth.nicknameLabel)).toBeInTheDocument(),
    )
    expect(screen.getByRole('button', { name: fa.auth.female })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: fa.auth.male })).toBeInTheDocument()
  })

  it('goes straight to panels when the user already exists', async () => {
    renderFlow()
    await reachCodeStep()
    mockFetchOnce({ ok: true, isNew: false })
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '۱۲۳۴۵۶' } })
    fireEvent.click(screen.getByRole('button', { name: fa.auth.login }))
    await waitFor(() => expect(push).toHaveBeenCalledWith('/panels'))
  })
})
