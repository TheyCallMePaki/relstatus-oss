import { isMethodEnabled } from '@/lib/payment-methods'

export interface PaymentGateway {
  request(
    amountToman: number,
    description: string,
    callbackUrl: string,
  ): Promise<{ authority: string; url: string }>
  verify(authority: string, amountToman: number): Promise<{ ok: boolean; refId?: string }>
}

/** ZarinPal takes rial. Everything in this codebase is toman. */
export function tomanToRial(toman: number): number {
  return toman * 10
}

export class FakeGateway implements PaymentGateway {
  requests: Array<{ amountToman: number; description: string }> = []

  async request(amountToman: number, description: string, _callbackUrl: string) {
    this.requests.push({ amountToman, description })
    const authority = `FAKE${this.requests.length.toString().padStart(32, '0')}`
    return { authority, url: `/api/billing/callback?Authority=${authority}&Status=OK` }
  }

  async verify(authority: string, _amountToman: number) {
    return { ok: true, refId: `ref-${authority.slice(-6)}` }
  }
}

const BASE = 'https://payment.zarinpal.com/pg'

export class ZarinPalGateway implements PaymentGateway {
  constructor(private merchantId: string) {}

  async request(amountToman: number, description: string, callbackUrl: string) {
    const res = await fetch(`${BASE}/v4/payment/request.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        merchant_id: this.merchantId,
        amount: tomanToRial(amountToman),
        description,
        callback_url: callbackUrl,
      }),
    })
    const body = await res.json()
    const authority = body?.data?.authority
    if (!authority) throw new Error(`ZarinPal request failed: ${JSON.stringify(body?.errors)}`)
    return { authority, url: `${BASE}/StartPay/${authority}` }
  }

  async verify(authority: string, amountToman: number) {
    const res = await fetch(`${BASE}/v4/payment/verify.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        merchant_id: this.merchantId,
        amount: tomanToRial(amountToman),
        authority,
      }),
    })
    const body = await res.json()
    const code = body?.data?.code
    // 100 = verified, 101 = already verified. Both mean the money arrived.
    if (code === 100 || code === 101) return { ok: true, refId: String(body.data.ref_id) }
    return { ok: false }
  }
}

let fake: FakeGateway | null = null

export function getGateway(): PaymentGateway {
  if (!isMethodEnabled('zarinpal')) {
    if (!fake) fake = new FakeGateway()
    return fake
  }
  const merchantId = process.env.ZARINPAL_MERCHANT_ID
  if (!merchantId) throw new Error('ZARINPAL_MERCHANT_ID is not set')
  return new ZarinPalGateway(merchantId)
}
