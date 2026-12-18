/**
 * Billing used to be one boolean. It is three flags, because card-to-card needs
 * no Enamad and goes live at launch, while ZarinPal waits months for approval.
 *
 * Access gating follows `paymentsLive()`, not any single method: the free tier
 * only means something once *someone* can actually pay.
 */
export type PaymentMethod = 'card_to_card' | 'bank_gateway' | 'zarinpal'

/** Iliya's order. This is the order the checkout screen lists them in. */
export const PAYMENT_METHODS: PaymentMethod[] = ['card_to_card', 'bank_gateway', 'zarinpal']

const ENV_FLAG: Record<PaymentMethod, string> = {
  card_to_card: 'PAY_CARD_TO_CARD',
  bank_gateway: 'PAY_BANK_GATEWAY',
  zarinpal: 'PAY_ZARINPAL',
}

export function isPaymentMethod(value: unknown): value is PaymentMethod {
  return typeof value === 'string' && (PAYMENT_METHODS as string[]).includes(value)
}

export function isMethodEnabled(method: PaymentMethod): boolean {
  // Registered so the rest of the system can name it, but there is no
  // implementation behind it — it needs a company and a bank contract first.
  if (method === 'bank_gateway') return false
  return process.env[ENV_FLAG[method]] === 'true'
}

export function enabledMethods(): PaymentMethod[] {
  return PAYMENT_METHODS.filter(isMethodEnabled)
}

/** True when money can change hands by any route at all. */
export function paymentsLive(): boolean {
  return enabledMethods().length > 0
}
