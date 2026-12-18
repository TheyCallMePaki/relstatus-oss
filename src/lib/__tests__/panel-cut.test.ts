import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import { eq } from 'drizzle-orm'
import { createTestDb } from '@/db/__tests__/testDb'
import { users, panels, panelMembers } from '@/db/schema'
import {
  createPanel,
  createInvite,
  acceptInvite,
  cutPanel,
  listArchives,
  listPanels,
  deleteArchive,
  ARCHIVE_CAP,
} from '@/lib/panel-service'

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

async function couple() {
  const panel = await createPanel(ctx.db, sara, 'female')
  const invite = await createInvite(ctx.db, panel.id, sara)
  if ('error' in invite) throw new Error(invite.error)
  await acceptInvite(ctx.db, invite.token, ali, 'male')
  return panel.id
}

describe('cutPanel', () => {
  it('is unilateral and ends the panel for both', async () => {
    const panelId = await couple()
    expect(await cutPanel(ctx.db, panelId, ali)).toEqual({ ok: true })

    expect(await listPanels(ctx.db, sara)).toHaveLength(0)
    expect(await listPanels(ctx.db, ali)).toHaveLength(0)
    expect(await listArchives(ctx.db, sara)).toHaveLength(1)
    expect(await listArchives(ctx.db, ali)).toHaveLength(1)
  })

  it('refuses someone who is not a member', async () => {
    const panel = await createPanel(ctx.db, sara, 'female')
    expect(await cutPanel(ctx.db, panel.id, ali)).toEqual({ ok: false, error: 'not_member' })
  })

  it('refuses to cut an already archived panel', async () => {
    const panelId = await couple()
    await cutPanel(ctx.db, panelId, sara)
    expect(await cutPanel(ctx.db, panelId, sara)).toEqual({
      ok: false,
      error: 'already_archived',
    })
  })

  it('demands a choice once the archive is full', async () => {
    for (let i = 0; i < ARCHIVE_CAP; i++) {
      const p = await createPanel(ctx.db, sara, 'female')
      await cutPanel(ctx.db, p.id, sara)
    }
    const extra = await createPanel(ctx.db, sara, 'female')
    const res = await cutPanel(ctx.db, extra.id, sara)
    expect(res.ok).toBe(false)
    if (res.ok) throw new Error('unreachable')
    expect(res.error).toBe('archive_full')
    expect(res.archives).toHaveLength(ARCHIVE_CAP)
  })

  it('succeeds when the user picks an archive to delete', async () => {
    const cut: string[] = []
    for (let i = 0; i < ARCHIVE_CAP; i++) {
      const p = await createPanel(ctx.db, sara, 'female')
      await cutPanel(ctx.db, p.id, sara)
      cut.push(p.id)
    }
    const extra = await createPanel(ctx.db, sara, 'female')
    expect(await cutPanel(ctx.db, extra.id, sara, { deleteArchiveId: cut[0] })).toEqual({
      ok: true,
    })
    expect(await listArchives(ctx.db, sara)).toHaveLength(ARCHIVE_CAP)
  })

  it('never blocks the other partner, even at their cap', async () => {
    for (let i = 0; i < ARCHIVE_CAP; i++) {
      const p = await createPanel(ctx.db, ali, 'male')
      await cutPanel(ctx.db, p.id, ali)
    }
    const shared = await couple()
    expect(await cutPanel(ctx.db, shared, sara)).toEqual({ ok: true })
    // Ali temporarily holds a fourth; he chooses what to drop next time he looks.
    expect(await listArchives(ctx.db, ali)).toHaveLength(ARCHIVE_CAP + 1)
  })
})

describe('deleteArchive', () => {
  it('does not touch the other partner copy', async () => {
    const panelId = await couple()
    await cutPanel(ctx.db, panelId, sara)

    expect(await deleteArchive(ctx.db, panelId, sara)).toEqual({ ok: true, purged: false })
    expect(await listArchives(ctx.db, sara)).toHaveLength(0)
    expect(await listArchives(ctx.db, ali)).toHaveLength(1)
  })

  it('hard-purges once both partners have deleted', async () => {
    const panelId = await couple()
    await cutPanel(ctx.db, panelId, sara)
    await deleteArchive(ctx.db, panelId, sara)

    expect(await deleteArchive(ctx.db, panelId, ali)).toEqual({ ok: true, purged: true })

    expect(await ctx.db.select().from(panels).where(eq(panels.id, panelId))).toHaveLength(0)
    expect(
      await ctx.db.select().from(panelMembers).where(eq(panelMembers.panelId, panelId)),
    ).toHaveLength(0)
  })

  it('refuses to delete a panel that is still active', async () => {
    const panelId = await couple()
    expect(await deleteArchive(ctx.db, panelId, sara)).toEqual({
      ok: false,
      error: 'not_archived',
    })
  })
})
