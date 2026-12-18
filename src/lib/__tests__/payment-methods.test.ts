import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import {
  PAYMENT_METHODS,
  isPaymentMethod,
  isMethodEnabled,
  enabledMethods,
  paymentsLive,
} from '@/lib/payment-methods'

const FLAGS = ['PAY_CARD_TO_CARD', 'PAY_BANK_GATEWAY', 'PAY_ZARINPAL']

function clearFlags() {
  for (const f of FLAGS) delete process.env[f]
}

beforeEach(clearFlags)
afterEach(clearFlags)

describe('the method list', () => {
  it('is card-to-card first, then bank gateway, then ZarinPal', () => {
    expect(PAYMENT_METHODS).toEqual(['card_to_card', 'bank_gateway', 'zarinpal'])
  })

  it('recognises its own ids and nothing else', () => {
    expect(isPaymentMethod('card_to_card')).toBe(true)
    expect(isPaymentMethod('paypal')).toBe(false)
    expect(isPaymentMethod(null)).toBe(false)
  })
})

describe('per-method flags', () => {
  it('is off unless the flag is exactly the string true', () => {
    expect(isMethodEnabled('card_to_card')).toBe(false)
    process.env.PAY_CARD_TO_CARD = 'yes'
    expect(isMethodEnabled('card_to_card')).toBe(false)
    process.env.PAY_CARD_TO_CARD = 'true'
    expect(isMethodEnabled('card_to_card')).toBe(true)
  })

  it('keeps the bank gateway off even when its flag is set, because it is unbuilt', () => {
    process.env.PAY_BANK_GATEWAY = 'true'
    expect(isMethodEnabled('bank_gateway')).toBe(false)
  })

  it('turns methods on one at a time', () => {
    process.env.PAY_CARD_TO_CARD = 'true'
    expect(enabledMethods()).toEqual(['card_to_card'])
    process.env.PAY_ZARINPAL = 'true'
    expect(enabledMethods()).toEqual(['card_to_card', 'zarinpal'])
  })
})

describe('paymentsLive', () => {
  it('is false when nothing is enabled', () => {
    expect(paymentsLive()).toBe(false)
  })

  it('is true as soon as one method is enabled', () => {
    process.env.PAY_CARD_TO_CARD = 'true'
    expect(paymentsLive()).toBe(true)
  })
})
