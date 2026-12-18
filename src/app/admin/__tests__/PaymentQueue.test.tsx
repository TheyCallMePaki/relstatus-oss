import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { PaymentQueue } from '../PaymentQueue'
import { fa } from '@/i18n/fa'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }))

const ROWS = [
  {
    id: 'p1',
    who: 'سارا',
    plan: fa.billing.plan1mo,
    amount: '100,000',
    reference: '100200300',
    submittedAt: '14 مرداد 1405',
  },
]

beforeEach(() => {
  refresh.mockClear()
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

describe('PaymentQueue', () => {
  it('says so when the queue is empty', () => {
    render(<PaymentQueue dict={fa} rows={[]} />)
    expect(screen.getByText(fa.admin.empty)).toBeInTheDocument()
  })

  it('shows who paid, how much, and their reference', () => {
    render(<PaymentQueue dict={fa} rows={ROWS} />)
    expect(screen.getByText('سارا')).toBeInTheDocument()
    expect(screen.getByText('100,000')).toBeInTheDocument()
    expect(screen.getByText('100200300')).toBeInTheDocument()
  })

  it('approves a payment and refreshes', async () => {
    render(<PaymentQueue dict={fa} rows={ROWS} />)
    mockFetchOnce({ ok: true })
    fireEvent.click(screen.getByRole('button', { name: fa.admin.approve }))

    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/admin/payments/p1',
        expect.objectContaining({ body: JSON.stringify({ action: 'approve' }) }),
      ),
    )
    expect(refresh).toHaveBeenCalled()
  })

  it('will not reject without a reason', async () => {
    render(<PaymentQueue dict={fa} rows={ROWS} />)
    fireEvent.click(screen.getByRole('button', { name: fa.admin.reject }))
    fireEvent.click(screen.getByRole('button', { name: fa.admin.confirmReject }))

    await waitFor(() =>
      expect(screen.getByText(fa.admin.errors.reason_required)).toBeInTheDocument(),
    )
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('sends the reason with the rejection', async () => {
    render(<PaymentQueue dict={fa} rows={ROWS} />)
    fireEvent.click(screen.getByRole('button', { name: fa.admin.reject }))
    fireEvent.change(screen.getByLabelText(fa.admin.rejectReason), {
      target: { value: 'مبلغ نمی‌خونه' },
    })
    mockFetchOnce({ ok: true })
    fireEvent.click(screen.getByRole('button', { name: fa.admin.confirmReject }))

    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/admin/payments/p1',
        expect.objectContaining({
          body: JSON.stringify({ action: 'reject', reason: 'مبلغ نمی‌خونه' }),
        }),
      ),
    )
  })
})
