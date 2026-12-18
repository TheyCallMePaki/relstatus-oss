import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest'
import { createTestDb } from '@/db/__tests__/testDb'
import { users } from '@/db/schema'
import { createPanel, createInvite, acceptInvite, getPanel } from '@/lib/panel-service'

let ctx: Awaited<ReturnType<typeof createTestDb>>
let sara: string
let ali: string
let reza: string

beforeAll(async () => {
  ctx = await createTestDb()
})
afterAll(async () => {
  await ctx.close()
})
beforeEach(async () => {
  vi.useRealTimers()
  await ctx.reset()
  const rows = await ctx.db
    .insert(users)
    .values([
      { phone: '+989121111111', nickname: 'سارا', gender: 'female' },
      { phone: '+989122222222', nickname: 'علی', gender: 'male' },
      { phone: '+989123333333', nickname: 'رضا', gender: 'male' },
    ])
    .returning()
  sara = rows[0].id
  ali = rows[1].id
  reza = rows[2].id
})

async function panelWithInvite() {
  const panel = await createPanel(ctx.db, sara, 'female')
  const invite = await createInvite(ctx.db, panel.id, sara)
  if ('error' in invite) throw new Error(invite.error)
  return { panelId: panel.id, token: invite.token }
}

describe('createInvite', () => {
  it('refuses someone who is not a member', async () => {
    const panel = await createPanel(ctx.db, sara, 'female')
    expect(await createInvite(ctx.db, panel.id, ali)).toEqual({ error: 'not_member' })
  })

  it('refuses once the panel already has two members', async () => {
    const { panelId, token } = await panelWithInvite()
    await acceptInvite(ctx.db, token, ali, 'male')
    expect(await createInvite(ctx.db, panelId, sara)).toEqual({ error: 'panel_full' })
  })
})

describe('acceptInvite', () => {
  it('adds the partner as member b with their chosen gender', async () => {
    const { panelId, token } = await panelWithInvite()
    expect(await acceptInvite(ctx.db, token, ali, 'male')).toEqual({ ok: true, panelId })

    const panel = await getPanel(ctx.db, panelId, ali)
    expect(panel?.members).toHaveLength(2)
    const b = panel!.members.find((m: { role: string }) => m.role === 'b')
    expect(b.userId).toBe(ali)
    expect(b.gender).toBe('male')
  })

  it('rejects an unknown token', async () => {
    expect(await acceptInvite(ctx.db, 'nonsense', ali, 'male')).toEqual({
      ok: false,
      error: 'invalid_token',
    })
  })

  it('cannot be used twice', async () => {
    const { token } = await panelWithInvite()
    await acceptInvite(ctx.db, token, ali, 'male')
    expect(await acceptInvite(ctx.db, token, reza, 'male')).toEqual({
      ok: false,
      error: 'already_used',
    })
  })

  it('rejects the panel creator joining their own panel', async () => {
    const { token } = await panelWithInvite()
    expect(await acceptInvite(ctx.db, token, sara, 'female')).toEqual({
      ok: false,
      error: 'already_member',
    })
  })

  it('rejects an expired invite', async () => {
    const { token } = await panelWithInvite()
    vi.useFakeTimers()
    vi.setSystemTime(new Date(Date.now() + 8 * 24 * 60 * 60 * 1000))
    expect(await acceptInvite(ctx.db, token, ali, 'male')).toEqual({
      ok: false,
      error: 'expired',
    })
  })
})
