import { FakeSmsSender } from './fake'
import { KavenegarSmsSender } from './kavenegar'
import type { SmsSender } from './types'

export type { SmsSender }
export { FakeSmsSender }

let fake: FakeSmsSender | null = null

export function getSmsSender(): SmsSender {
  if (process.env.SMS_PROVIDER === 'fake') {
    if (!fake) fake = new FakeSmsSender()
    return fake
  }
  const key = process.env.KAVENEGAR_API_KEY
  if (!key) throw new Error('KAVENEGAR_API_KEY is not set')
  const template = process.env.KAVENEGAR_OTP_TEMPLATE
  if (!template) throw new Error('KAVENEGAR_OTP_TEMPLATE is not set')
  return new KavenegarSmsSender(key, template)
}
