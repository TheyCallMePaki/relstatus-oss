import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { SubscriptionPanel } from '../SubscriptionPanel'
import { fa } from '@/i18n/fa'
import { interpolate } from '@/i18n'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }))

const PLANS = [
  { id: '1mo' as const, label: fa.billing.plan1mo, price: '100,000' },
  { id: '3mo' as const, label: fa.billing.plan3mo, price: '250,000' },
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

function renderPanel(props: Partial<Parameters<typeof SubscriptionPanel>[0]> = {}) {
  return render(
    <SubscriptionPanel
      dict={fa}
      plans={PLANS}
      expiresAt={null}
      methods={['zarinpal']}
      card={null}
      pending={false}
      rejection={null}
      notice={null}
      {...props}
    />,
  )
}

describe('SubscriptionPanel', () => {
  it('shows when the subscription runs out', () => {
    renderPanel({ expiresAt: '14 مرداد 1405' })
    expect(
      screen.getByText(interpolate(fa.billing.activeUntil, { date: '14 مرداد 1405' })),
    ).toBeInTheDocument()
  })

  it('says so when there is no subscription', () => {
    renderPanel()
    expect(screen.getByText(fa.billing.inactive)).toBeInTheDocument()
  })

  it('lists both plans with prices in Latin digits', () => {
    renderPanel()
    expect(screen.getByText(interpolate(fa.billing.price, { toman: '100,000' }))).toBeInTheDocument()
    expect(screen.getByText(interpolate(fa.billing.price, { toman: '250,000' }))).toBeInTheDocument()
  })

  it('shows the beta notice and does not let anyone buy while nothing is live', () => {
    renderPanel({ methods: [] })
    expect(screen.getByText(fa.billing.betaNotice)).toBeInTheDocument()
    for (const button of screen.getAllByRole('button', { name: fa.billing.buy })) {
      expect(button).toBeDisabled()
    }
  })

  it('sends the buyer to the gateway', async () => {
    renderPanel()
    mockFetchOnce({ ok: true, url: 'https://payment.example/pg/StartPay/A1' })
    fireEvent.click(screen.getAllByRole('button', { name: fa.billing.buy })[0])
    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/billing/checkout',
        expect.objectContaining({ body: JSON.stringify({ plan: '1mo' }) }),
      ),
    )
  })

  it('redeems a prize code and reports the months added', async () => {
    renderPanel()
    mockFetchOnce({ ok: true, months: 3 })
    fireEvent.change(screen.getByLabelText(fa.billing.codeLabel), {
      target: { value: 'k7rq2xpmhd' },
    })
    fireEvent.click(screen.getByRole('button', { name: fa.billing.redeem }))

    await waitFor(() =>
      expect(
        screen.getByText(interpolate(fa.billing.redeemed, { months: '3' })),
      ).toBeInTheDocument(),
    )
    expect(refresh).toHaveBeenCalled()
  })

  it('refuses a code issued to someone else', async () => {
    renderPanel()
    mockFetchOnce({ ok: false, error: 'not_yours' })
    fireEvent.change(screen.getByLabelText(fa.billing.codeLabel), { target: { value: 'ABCDEFGHJK' } })
    fireEvent.click(screen.getByRole('button', { name: fa.billing.redeem }))
    await waitFor(() =>
      expect(screen.getByText(fa.billing.errors.not_yours)).toBeInTheDocument(),
    )
  })

  it('shows what came back from the gateway', () => {
    renderPanel({ notice: { kind: 'ok', text: fa.billing.paid } })
    expect(screen.getByText(fa.billing.paid)).toBeInTheDocument()
  })
})

describe('card to card', () => {
  const CARD = { number: '6037991234567890', holder: 'ایلیا پاکرایی' }

  it('shows the destination card and the reference field', () => {
    renderPanel({ methods: ['card_to_card'], card: CARD })
    expect(screen.getByText(CARD.number)).toBeInTheDocument()
    expect(screen.getByText(CARD.holder)).toBeInTheDocument()
    expect(screen.getByLabelText(fa.billing.referenceLabel)).toBeInTheDocument()
  })

  it('submits the chosen plan with the reference', async () => {
    renderPanel({ methods: ['card_to_card'], card: CARD })
    fireEvent.change(screen.getByLabelText(fa.billing.referenceLabel), {
      target: { value: '100200300' },
    })
    mockFetchOnce({ ok: true })
    fireEvent.click(screen.getByRole('button', { name: fa.billing.submitTransfer }))

    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/billing/card-transfer',
        expect.objectContaining({
          body: JSON.stringify({ plan: '1mo', reference: '100200300' }),
        }),
      ),
    )
    expect(screen.getByText(fa.billing.transferSubmitted)).toBeInTheDocument()
  })

  it('tells someone their payment is still being checked', () => {
    renderPanel({ methods: ['card_to_card'], card: CARD, pending: true })
    expect(screen.getByText(fa.billing.transferPending)).toBeInTheDocument()
    expect(screen.queryByLabelText(fa.billing.referenceLabel)).not.toBeInTheDocument()
  })

  it('shows why the last payment was turned down', () => {
    renderPanel({ methods: ['card_to_card'], card: CARD, rejection: 'مبلغ نمی‌خونه' })
    expect(
      screen.getByText(interpolate(fa.billing.transferRejected, { reason: 'مبلغ نمی‌خونه' })),
    ).toBeInTheDocument()
  })
})
