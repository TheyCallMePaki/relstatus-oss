import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { FakeGateway, getGateway, tomanToRial } from '@/lib/zarinpal'

beforeEach(() => {
  delete process.env.PAY_ZARINPAL
})
afterEach(() => {
  delete process.env.PAY_ZARINPAL
})

describe('tomanToRial', () => {
  it('multiplies by ten', () => {
    expect(tomanToRial(100_000)).toBe(1_000_000)
    expect(tomanToRial(250_000)).toBe(2_500_000)
  })
})

describe('getGateway', () => {
  it('returns the fake while ZarinPal is off', () => {
    expect(getGateway()).toBeInstanceOf(FakeGateway)
  })
})

describe('FakeGateway', () => {
  it('round-trips a request and a verify', async () => {
    const gw = new FakeGateway()
    const { authority, url } = await gw.request(100_000, 'یک ماه', '/cb')
    expect(authority).toMatch(/^FAKE/)
    expect(url).toContain(authority)

    const verified = await gw.verify(authority, 100_000)
    expect(verified.ok).toBe(true)
    expect(verified.refId).toBeTruthy()
  })

  it('records what it was asked to charge', async () => {
    const gw = new FakeGateway()
    await gw.request(250_000, 'سه ماه', '/cb')
    expect(gw.requests).toEqual([{ amountToman: 250_000, description: 'سه ماه' }])
  })
})
