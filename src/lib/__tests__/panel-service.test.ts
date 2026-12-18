import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import { createTestDb } from '@/db/__tests__/testDb'
import { users } from '@/db/schema'
import { createPanel, listPanels, getPanel } from '@/lib/panel-service'

let ctx: Awaited<ReturnType<typeof createTestDb>>
let sara: string
let ali: string

beforeAll(async () => {
  ctx = await createTestDb()
})
afterAll(async () => {
  await ctx.close()
})
beforeEach(async () => {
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

describe('createPanel', () => {
  it('creates an active panel with the creator as member a', async () => {
    const panel = await createPanel(ctx.db, sara, 'female', 'ما')
    const found = await getPanel(ctx.db, panel.id, sara)
    expect(found?.status).toBe('active')
    expect(found?.name).toBe('ما')
    expect(found?.members).toHaveLength(1)
    expect(found?.members[0].role).toBe('a')
    expect(found?.members[0].gender).toBe('female')
  })

  it('lets one user hold several panels at once', async () => {
    await createPanel(ctx.db, sara, 'female')
    await createPanel(ctx.db, sara, 'female')
    expect(await listPanels(ctx.db, sara)).toHaveLength(2)
  })
})

describe('getPanel', () => {
  it('returns null for someone who is not a member', async () => {
    const panel = await createPanel(ctx.db, sara, 'female')
    expect(await getPanel(ctx.db, panel.id, ali)).toBeNull()
  })
})

describe('listPanels', () => {
  it('does not list other people panels', async () => {
    await createPanel(ctx.db, sara, 'female')
    expect(await listPanels(ctx.db, ali)).toHaveLength(0)
  })
})
