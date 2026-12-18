import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { adminPhones, isAdminPhone } from '@/lib/admin'

beforeEach(() => {
  delete process.env.ADMIN_PHONES
})
afterEach(() => {
  delete process.env.ADMIN_PHONES
})

describe('adminPhones', () => {
  it('is empty when nothing is configured', () => {
    expect(adminPhones()).toEqual([])
  })

  it('normalises every form Iliya might type', () => {
    process.env.ADMIN_PHONES = '09121111111, +989122222222 ,00989123333333'
    expect(adminPhones()).toEqual(['+989121111111', '+989122222222', '+989123333333'])
  })

  it('drops entries that are not Iranian mobile numbers', () => {
    process.env.ADMIN_PHONES = '09121111111,hello,02112345678'
    expect(adminPhones()).toEqual(['+989121111111'])
  })
})

describe('isAdminPhone', () => {
  it('says no to everyone when the list is empty', () => {
    expect(isAdminPhone('+989121111111')).toBe(false)
  })

  it('recognises a listed number whatever shape it arrives in', () => {
    process.env.ADMIN_PHONES = '09121111111'
    expect(isAdminPhone('+989121111111')).toBe(true)
    expect(isAdminPhone('09121111111')).toBe(true)
    expect(isAdminPhone('+989129999999')).toBe(false)
  })
})
