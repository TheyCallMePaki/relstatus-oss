import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest'
import { eq } from 'drizzle-orm'
import { createTestDb } from '@/db/__tests__/testDb'
import { users, payments } from '@/db/schema'
import { getEntitlement } from '@/lib/billing-service'
import {
  submitCardTransfer,
  listPendingPayments,
  approvePayment,
  rejectPayment,
} from '@/lib/card-payment'

let ctx: Awaited<ReturnType<typeof createTestDb>>
let sara: string
let ali: string

beforeAll(async () => {
  ctx = await createTestDb()
})
afterAll(async () => {
  await ctx.close()
  delete process.env.PAY_CARD_TO_CARD
})
beforeEach(async () => {
  process.env.PAY_CARD_TO_CARD = 'true'
  await ctx.reset()
  const rows = await ctx.db
    .insert(users)
    .values([
      { phone: '+989121111111', nickname: 'سارا', gender: 'female' },
      { phone: '+989122222222', nickname: 'علی', gender: 'male' },
    ])
    .returning()
  sara = rows[0].id
  ali = rows[1].id
})
afterEach(() => {
  delete process.env.PAY_CARD_TO_CARD
})

describe('submitCardTransfer', () => {
  it('creates a pending payment for the plan price', async () => {
    const result = await submitCardTransfer(ctx.db, sara, '3mo', { reference: '100200300' })
    expect(result.ok).toBe(true)

    const [row] = await ctx.db.select().from(payments)
    expect(row.status).toBe('pending')
    expect(row.method).toBe('card_to_card')
    expect(row.amountToman).toBe(250_000)
    expect(row.proofReference).toBe('100200300')
  })

  it('refuses an unknown plan', async () => {
    expect(await submitCardTransfer(ctx.db, sara, 'lifetime')).toEqual({
      ok: false,
      error: 'invalid_plan',
    })
  })

  it('refuses while card-to-card is switched off', async () => {
    delete process.env.PAY_CARD_TO_CARD
    expect(await submitCardTransfer(ctx.db, sara, '1mo')).toEqual({
      ok: false,
      error: 'method_disabled',
    })
  })

  it('allows only one pending submission per person', async () => {
    await submitCardTransfer(ctx.db, sara, '1mo', { reference: '111' })
    expect(await submitCardTransfer(ctx.db, sara, '1mo', { reference: '222' })).toEqual({
      ok: false,
      error: 'pending_exists',
    })
  })

  it('lets someone submit again once the first was decided', async () => {
    const first = await submitCardTransfer(ctx.db, sara, '1mo', { reference: '111' })
    if (!first.ok) throw new Error(first.error)
    await rejectPayment(ctx.db, first.paymentId, ali, 'رسید نامفهوم بود')

    const second = await submitCardTransfer(ctx.db, sara, '1mo', { reference: '222' })
    expect(second.ok).toBe(true)
  })

  it('refuses a transfer reference someone already claimed', async () => {
    await submitCardTransfer(ctx.db, sara, '1mo', { reference: '999' })
    expect(await submitCardTransfer(ctx.db, ali, '1mo', { reference: '999' })).toEqual({
      ok: false,
      error: 'duplicate_reference',
    })
  })

  it('normalises Persian digits typed into the reference', async () => {
    await submitCardTransfer(ctx.db, sara, '1mo', { reference: '۱۲۳۴۵' })
    const [row] = await ctx.db.select().from(payments)
    expect(row.proofReference).toBe('12345')
  })
})

describe('listPendingPayments', () => {
  it('returns pending rows with the person attached, oldest first', async () => {
    await submitCardTransfer(ctx.db, sara, '1mo', { reference: '1' })
    await submitCardTransfer(ctx.db, ali, '3mo', { reference: '2' })

    const queue = await listPendingPayments(ctx.db)
    expect(queue).toHaveLength(2)
    expect(queue[0].nickname).toBe('سارا')
    expect(queue[0].plan).toBe('1mo')
    expect(queue[1].amountToman).toBe(250_000)
  })

  it('drops anything already decided', async () => {
    const p = await submitCardTransfer(ctx.db, sara, '1mo', { reference: '1' })
    if (!p.ok) throw new Error(p.error)
    await approvePayment(ctx.db, p.paymentId, ali)
    expect(await listPendingPayments(ctx.db)).toEqual([])
  })
})

describe('approvePayment', () => {
  it('grants exactly the plan months and records who approved it', async () => {
    const p = await submitCardTransfer(ctx.db, sara, '3mo', { reference: '1' })
    if (!p.ok) throw new Error(p.error)

    const result = await approvePayment(ctx.db, p.paymentId, ali)
    expect(result).toMatchObject({ ok: true, months: 3 })

    const entitlement = await getEntitlement(ctx.db, sara)
    expect(entitlement.active).toBe(true)

    const [row] = await ctx.db.select().from(payments).where(eq(payments.id, p.paymentId))
    expect(row.status).toBe('paid')
    expect(row.reviewedByUserId).toBe(ali)
    expect(row.reviewedAt).not.toBeNull()
  })

  it('refuses to approve the same payment twice', async () => {
    const p = await submitCardTransfer(ctx.db, sara, '1mo', { reference: '1' })
    if (!p.ok) throw new Error(p.error)
    await approvePayment(ctx.db, p.paymentId, ali)
    expect(await approvePayment(ctx.db, p.paymentId, ali)).toEqual({
      ok: false,
      error: 'not_pending',
    })
  })

  it('refuses a payment that does not exist', async () => {
    expect(
      await approvePayment(ctx.db, '00000000-0000-0000-0000-000000000000', ali),
    ).toEqual({ ok: false, error: 'not_found' })
  })
})

describe('rejectPayment', () => {
  it('stores the reason and grants nothing', async () => {
    const p = await submitCardTransfer(ctx.db, sara, '1mo', { reference: '1' })
    if (!p.ok) throw new Error(p.error)

    expect(await rejectPayment(ctx.db, p.paymentId, ali, 'مبلغ نمی‌خونه')).toEqual({ ok: true })

    const [row] = await ctx.db.select().from(payments).where(eq(payments.id, p.paymentId))
    expect(row.status).toBe('rejected')
    expect(row.rejectionReason).toBe('مبلغ نمی‌خونه')
    expect((await getEntitlement(ctx.db, sara)).active).toBe(false)
  })

  it('insists on a reason, because the user reads it', async () => {
    const p = await submitCardTransfer(ctx.db, sara, '1mo', { reference: '1' })
    if (!p.ok) throw new Error(p.error)
    expect(await rejectPayment(ctx.db, p.paymentId, ali, '   ')).toEqual({
      ok: false,
      error: 'reason_required',
    })
  })
})
