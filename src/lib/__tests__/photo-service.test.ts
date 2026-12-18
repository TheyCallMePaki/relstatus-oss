import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import sharp from 'sharp'
import { rm } from 'node:fs/promises'
import { createTestDb } from '@/db/__tests__/testDb'
import { users, photos } from '@/db/schema'
import { storePhoto, deletePhoto } from '@/lib/photo-service'
import { getStorage } from '@/lib/storage'
import { MAX_UPLOAD_BYTES } from '@/lib/images'

const ROOT = '.storage-test-photos'

let ctx: Awaited<ReturnType<typeof createTestDb>>
let sara: string

const jpeg = (width = 1200, height = 900) =>
  sharp({ create: { width, height, channels: 3, background: '#ff7eb6' } }).jpeg().toBuffer()

beforeAll(async () => {
  process.env.STORAGE_ROOT = ROOT
  ctx = await createTestDb()
})

afterAll(async () => {
  await ctx.close()
  await rm(ROOT, { recursive: true, force: true })
  delete process.env.STORAGE_ROOT
})

beforeEach(async () => {
  await ctx.reset()
  await rm(ROOT, { recursive: true, force: true })
  const rows = await ctx.db
    .insert(users)
    .values({ phone: '+989121111111', nickname: 'سارا', gender: 'female' })
    .returning()
  sara = rows[0].id
})

describe('storing a photo', () => {
  it('writes both sizes and returns an id', async () => {
    const r = await storePhoto(ctx.db, { uploaderUserId: sara, bytes: await jpeg(), mime: 'image/jpeg' })
    expect(r.ok).toBe(true)
    if (!r.ok) return

    const row = (await ctx.db.select().from(photos))[0]
    expect(row.id).toBe(r.photoId)
    expect(await getStorage().get(row.fullKey)).not.toBeNull()
    expect(await getStorage().get(row.thumbKey)).not.toBeNull()
  })

  it('records the stored size, not the uploaded size', async () => {
    const original = await jpeg(3000, 2000)
    const r = await storePhoto(ctx.db, { uploaderUserId: sara, bytes: original, mime: 'image/jpeg' })
    if (!r.ok) throw new Error('expected ok')

    const row = (await ctx.db.select().from(photos))[0]
    const stored = await getStorage().get(row.fullKey)
    expect(row.bytes).toBe(stored!.length)
    expect(row.bytes).toBeLessThan(original.length)
  })

  it('gives every photo unguessable keys of its own', async () => {
    const a = await storePhoto(ctx.db, { uploaderUserId: sara, bytes: await jpeg(), mime: 'image/jpeg' })
    const b = await storePhoto(ctx.db, { uploaderUserId: sara, bytes: await jpeg(), mime: 'image/jpeg' })
    if (!a.ok || !b.ok) throw new Error('expected ok')

    const rows = await ctx.db.select().from(photos)
    const keys = rows.flatMap((r) => [r.fullKey, r.thumbKey])
    expect(new Set(keys).size).toBe(4)
  })
})

describe('a rejected upload leaves nothing behind', () => {
  it('writes no row and no bytes when the file is not an image', async () => {
    const r = await storePhoto(ctx.db, {
      uploaderUserId: sara,
      bytes: Buffer.from('not an image'),
      mime: 'image/jpeg',
    })
    expect(r).toEqual({ ok: false, error: 'not_an_image' })
    expect(await ctx.db.select().from(photos)).toHaveLength(0)
  })

  it('refuses the wrong type', async () => {
    const r = await storePhoto(ctx.db, {
      uploaderUserId: sara,
      bytes: Buffer.from('%PDF-1.4'),
      mime: 'application/pdf',
    })
    expect(r).toEqual({ ok: false, error: 'wrong_type' })
    expect(await ctx.db.select().from(photos)).toHaveLength(0)
  })

  it('refuses anything over the cap', async () => {
    const r = await storePhoto(ctx.db, {
      uploaderUserId: sara,
      bytes: Buffer.alloc(MAX_UPLOAD_BYTES + 1),
      mime: 'image/jpeg',
    })
    expect(r).toEqual({ ok: false, error: 'too_large' })
    expect(await ctx.db.select().from(photos)).toHaveLength(0)
  })
})

describe('deleting a photo', () => {
  it('removes the row and both files', async () => {
    const r = await storePhoto(ctx.db, { uploaderUserId: sara, bytes: await jpeg(), mime: 'image/jpeg' })
    if (!r.ok) throw new Error('expected ok')
    const row = (await ctx.db.select().from(photos))[0]

    await deletePhoto(ctx.db, r.photoId)

    expect(await ctx.db.select().from(photos)).toHaveLength(0)
    expect(await getStorage().get(row.fullKey)).toBeNull()
    expect(await getStorage().get(row.thumbKey)).toBeNull()
  })

  it('is safe to call for a photo that is already gone', async () => {
    await expect(
      deletePhoto(ctx.db, '00000000-0000-0000-0000-000000000000'),
    ).resolves.toBeUndefined()
  })
})
