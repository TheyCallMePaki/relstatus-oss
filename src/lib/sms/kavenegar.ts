import type { SmsSender } from './types'

const BASE = 'https://api.kavenegar.com/v1'

export class KavenegarSmsSender implements SmsSender {
  constructor(
    private apiKey: string,
    private otpTemplate: string,
  ) {}

  /**
   * verify/lookup — shared lines, pre-approved template, no line rental.
   * The template is configured in the Kavenegar panel and receives the code
   * as its %token.
   */
  async sendOtp(to: string, code: string): Promise<void> {
    const params = new URLSearchParams({
      receptor: to,
      token: code,
      template: this.otpTemplate,
    })
    const res = await fetch(`${BASE}/${this.apiKey}/verify/lookup.json?${params}`)
    if (!res.ok) throw new Error(`Kavenegar verify/lookup responded ${res.status}`)
  }

  /** sms/send — requires a rented dedicated line. */
  async send(to: string, text: string): Promise<void> {
    const body = new URLSearchParams({ receptor: to, message: text })
    const res = await fetch(`${BASE}/${this.apiKey}/sms/send.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    })
    if (!res.ok) throw new Error(`Kavenegar sms/send responded ${res.status}`)
  }
}
