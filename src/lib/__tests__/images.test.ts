import { describe, it, expect } from 'vitest'
import sharp from 'sharp'
import { processImage, MAX_UPLOAD_BYTES } from '../images'

const jpeg = (width = 2000, height = 1500) =>
  sharp({ create: { width, height, channels: 3, background: '#ff7eb6' } }).jpeg().toBuffer()

describe('the one upload path', () => {
  it('converts a JPEG to WebP and makes a thumbnail', async () => {
    const r = await processImage(await jpeg(), 'image/jpeg')
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect((await sharp(r.full).metadata()).format).toBe('webp')
    expect((await sharp(r.thumb).metadata()).format).toBe('webp')
  })

  it('makes the thumbnail much smaller than the full image', async () => {
    const r = await processImage(await jpeg(), 'image/jpeg')
    if (!r.ok) throw new Error('expected ok')
    const full = await sharp(r.full).metadata()
    const thumb = await sharp(r.thumb).metadata()
    expect(thumb.width!).toBeLessThan(full.width!)
    expect(r.thumb.length).toBeLessThan(r.full.length)
  })

  it('does not blow a small image up to the maximum width', async () => {
    const r = await processImage(await jpeg(300, 300), 'image/jpeg')
    if (!r.ok) throw new Error('expected ok')
    expect((await sharp(r.full).metadata()).width).toBe(300)
  })

  it('accepts PNG too', async () => {
    const png = await sharp({ create: { width: 300, height: 300, channels: 3, background: '#ffffff' } })
      .png()
      .toBuffer()
    expect((await processImage(png, 'image/png')).ok).toBe(true)
  })

  it('rejects anything that is not JPEG or PNG', async () => {
    expect(await processImage(Buffer.from('%PDF-1.4'), 'application/pdf')).toEqual({
      ok: false,
      error: 'wrong_type',
    })
  })

  it('rejects over the size cap before doing any work', async () => {
    expect(await processImage(Buffer.alloc(MAX_UPLOAD_BYTES + 1), 'image/jpeg')).toEqual({
      ok: false,
      error: 'too_large',
    })
  })

  it('rejects a file that claims to be a JPEG but is not', async () => {
    expect(await processImage(Buffer.from('this is not an image'), 'image/jpeg')).toEqual({
      ok: false,
      error: 'not_an_image',
    })
  })

  it('keeps a photo well under a megabyte, which is what the bandwidth bill cares about', async () => {
    const r = await processImage(await jpeg(3000, 2000), 'image/jpeg')
    if (!r.ok) throw new Error('expected ok')
    expect(r.full.length).toBeLessThan(1024 * 1024)
  })
})
