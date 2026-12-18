import sharp from 'sharp'

/** 10 MB, per the spec. Checked before any decoding work happens. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024

const ACCEPTED = new Set(['image/jpeg', 'image/png'])

/** Wide enough for a phone screen at 2x, and not one pixel more than we pay for. */
const FULL_MAX_WIDTH = 1600
const THUMB_WIDTH = 400

export type ProcessResult =
  | { ok: true; full: Buffer; thumb: Buffer }
  | { ok: false; error: 'too_large' | 'wrong_type' | 'not_an_image' }

/**
 * The single upload path for the whole site — journal photos, prize-mission
 * proof and card-to-card proof all come through here.
 *
 * WebP typically cuts these files by 60-80%, and storage plus Iranian mobile
 * bandwidth are the two running costs of this product. The original is never
 * kept.
 *
 * Re-encoding also strips EXIF, which means GPS coordinates never reach the
 * database. Nobody asked for that; it is simply the right default for a
 * product built on the promise that nobody opens your photos.
 */
export async function processImage(bytes: Buffer, mime: string): Promise<ProcessResult> {
  if (bytes.length > MAX_UPLOAD_BYTES) return { ok: false, error: 'too_large' }
  if (!ACCEPTED.has(mime)) return { ok: false, error: 'wrong_type' }

  try {
    // .rotate() with no argument applies the EXIF orientation before it is
    // stripped — otherwise every photo taken sideways stays sideways.
    const [full, thumb] = await Promise.all([
      sharp(bytes)
        .rotate()
        .resize({ width: FULL_MAX_WIDTH, withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer(),
      sharp(bytes)
        .rotate()
        .resize({ width: THUMB_WIDTH, withoutEnlargement: true })
        .webp({ quality: 70 })
        .toBuffer(),
    ])

    return { ok: true, full, thumb }
  } catch {
    // A file that claims image/jpeg and isn't. The person gets a clear
    // Persian sentence, not a stack trace.
    return { ok: false, error: 'not_an_image' }
  }
}
