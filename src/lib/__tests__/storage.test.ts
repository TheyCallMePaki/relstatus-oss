import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import { rm } from 'node:fs/promises'
import { LocalDiskStorage } from '../storage/local-disk'

const ROOT = '.storage-test'

describe('local disk storage', () => {
  beforeEach(async () => {
    await rm(ROOT, { recursive: true, force: true })
  })

  afterAll(async () => {
    await rm(ROOT, { recursive: true, force: true })
  })

  it('stores bytes and reads them back', async () => {
    const s = new LocalDiskStorage(ROOT)
    await s.put('a/b.webp', Buffer.from('hello'), 'image/webp')
    expect((await s.get('a/b.webp'))?.toString()).toBe('hello')
  })

  it('returns null for a key that was never written', async () => {
    expect(await new LocalDiskStorage(ROOT).get('nope.webp')).toBeNull()
  })

  it('deletes, and deleting twice is not an error', async () => {
    const s = new LocalDiskStorage(ROOT)
    await s.put('x.webp', Buffer.from('x'), 'image/webp')
    await s.delete('x.webp')
    await s.delete('x.webp')
    expect(await s.get('x.webp')).toBeNull()
  })

  it('refuses a key that climbs out of the root', async () => {
    const s = new LocalDiskStorage(ROOT)
    await expect(s.put('../escape.webp', Buffer.from('x'), 'image/webp')).rejects.toThrow()
  })

  it('refuses to read its way out of the root too', async () => {
    const s = new LocalDiskStorage(ROOT)
    await expect(s.get('../../etc/hosts')).rejects.toThrow()
  })
})
