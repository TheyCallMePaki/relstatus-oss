import type { SmsSender } from './types'

export class FakeSmsSender implements SmsSender {
  sent: Array<{ to: string; text: string }> = []
  otps: Array<{ to: string; code: string }> = []

  async sendOtp(to: string, code: string): Promise<void> {
    this.otps.push({ to, code })
    this.sent.push({ to, text: `otp:${code}` })
  }

  async send(to: string, text: string): Promise<void> {
    this.sent.push({ to, text })
  }
}
