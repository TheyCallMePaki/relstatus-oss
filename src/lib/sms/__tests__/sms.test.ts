import { describe, it, expect, beforeEach } from 'vitest'
import { FakeSmsSender } from '@/lib/sms/fake'
import { getSmsSender } from '@/lib/sms'

beforeEach(() => {
  process.env.SMS_PROVIDER = 'fake'
})

describe('FakeSmsSender', () => {
  it('records an OTP separately from free-form text', async () => {
    const sender = new FakeSmsSender()
    await sender.sendOtp('+989121234567', '123456')
    expect(sender.otps).toEqual([{ to: '+989121234567', code: '123456' }])
  })

  it('records free-form text', async () => {
    const sender = new FakeSmsSender()
    await sender.send('+989121234567', 'سلام')
    expect(sender.sent).toEqual([{ to: '+989121234567', text: 'سلام' }])
  })
})

describe('getSmsSender', () => {
  it('returns the fake when SMS_PROVIDER is fake', () => {
    expect(getSmsSender()).toBeInstanceOf(FakeSmsSender)
  })
})
