import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import { createTestDb } from '@/db/__tests__/testDb'
import { users } from '@/db/schema'
import { saveAvatarPart, getAvatar, EMPTY_AVATAR, AVATAR_PARTS } from '@/lib/avatar'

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

describe('a half-finished avatar is valid', () => {
  it('reads back all-null for someone who never opened the picker', async () => {
    expect(await getAvatar(ctx.db, sara)).toEqual(EMPTY_AVATAR)
  })

  it('saves one part and leaves the rest alone', async () => {
    await saveAvatarPart(ctx.db, { userId: sara, part: 'hairShape', value: 'bob' })
    const avatar = await getAvatar(ctx.db, sara)
    expect(avatar.hairShape).toBe('bob')
    expect(avatar.outfit).toBeNull()
  })

  it('adds a second part without losing the first', async () => {
    await saveAvatarPart(ctx.db, { userId: sara, part: 'hairShape', value: 'bob' })
    await saveAvatarPart(ctx.db, { userId: sara, part: 'outfit', value: 'dress' })
    const avatar = await getAvatar(ctx.db, sara)
    expect(avatar).toMatchObject({ hairShape: 'bob', outfit: 'dress' })
  })

  it('updates rather than duplicating when the same part is picked twice', async () => {
    await saveAvatarPart(ctx.db, { userId: sara, part: 'hairShape', value: 'bob' })
    await saveAvatarPart(ctx.db, { userId: sara, part: 'hairShape', value: 'curly' })
    expect((await getAvatar(ctx.db, sara)).hairShape).toBe('curly')
  })
})

describe('what will not be accepted', () => {
  it('refuses a part that does not exist', async () => {
    expect(await saveAvatarPart(ctx.db, { userId: sara, part: 'skinTone', value: 'x' })).toEqual({
      ok: false,
      error: 'unknown_part',
    })
  })

  it('refuses a value outside the list — these strings end up inside SVG', async () => {
    const r = await saveAvatarPart(ctx.db, {
      userId: sara,
      part: 'hairColour',
      value: '"><script>',
    })
    expect(r).toEqual({ ok: false, error: 'bad_value' })
    expect(await getAvatar(ctx.db, sara)).toEqual(EMPTY_AVATAR)
  })
})

describe('whose avatar it is', () => {
  it('keeps two people’s avatars entirely separate', async () => {
    await saveAvatarPart(ctx.db, { userId: sara, part: 'hairShape', value: 'long' })
    await saveAvatarPart(ctx.db, { userId: ali, part: 'hairShape', value: 'buzz' })
    expect((await getAvatar(ctx.db, sara)).hairShape).toBe('long')
    expect((await getAvatar(ctx.db, ali)).hairShape).toBe('buzz')
  })
})

describe('the parts added in v2', () => {
  it('saves headwear, facial hair and a background, each on its own', async () => {
    await saveAvatarPart(ctx.db, { userId: sara, part: 'headwear', value: 'scarf' })
    await saveAvatarPart(ctx.db, { userId: sara, part: 'facialHair', value: 'beard' })
    await saveAvatarPart(ctx.db, { userId: sara, part: 'background', value: 'mint' })

    expect(await getAvatar(ctx.db, sara)).toMatchObject({
      headwear: 'scarf',
      facialHair: 'beard',
      background: 'mint',
    })
  })

  it('still refuses a value outside the list, on the new parts too', async () => {
    expect(
      await saveAvatarPart(ctx.db, { userId: sara, part: 'headwear', value: '<script>' }),
    ).toEqual({ ok: false, error: 'bad_value' })
    expect(
      await saveAvatarPart(ctx.db, { userId: sara, part: 'background', value: 'chartreuse' }),
    ).toEqual({ ok: false, error: 'bad_value' })
  })

  it('accepts every value it offers — the lists and the drawing cannot drift', async () => {
    for (const [part, values] of Object.entries(AVATAR_PARTS)) {
      for (const value of values) {
        const result = await saveAvatarPart(ctx.db, { userId: sara, part, value })
        expect(result, `${part}=${value}`).toMatchObject({ ok: true })
      }
    }
  })
})
