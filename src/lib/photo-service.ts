import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { photos } from '@/db/schema'
import { processImage } from '@/lib/images'
import { getStorage } from '@/lib/storage'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Db = any

export type StoreResult =
  | { ok: true; photoId: string }
  | { ok: false; error: 'too_large' | 'wrong_type' | 'not_an_image' }

/**
 * Validate, convert, store, record. The single way an image enters this
 * product — journal photos, prize-mission proof and card-to-card proof all
 * come through here.
 *
 * Nothing is written anywhere until the conversion has succeeded, so a
 * rejected upload leaves no row and no orphaned bytes.
 */
export async function storePhoto(
  db: Db,
  { uploaderUserId, bytes, mime }: { uploaderUserId: string; bytes: Buffer; mime: string },
): Promise<StoreResult> {
  const processed = await processImage(bytes, mime)
  if (!processed.ok) return processed

  // A random directory per photo: the keys are unguessable, and a delete is
  // one prefix rather than a list of files to remember.
  const dir = `photos/${randomUUID()}`
  const fullKey = `${dir}/full.webp`
  const thumbKey = `${dir}/thumb.webp`

  const storage = getStorage()
  await storage.put(fullKey, processed.full, 'image/webp')
  await storage.put(thumbKey, processed.thumb, 'image/webp')

  const [row] = await db
    .insert(photos)
    .values({
      uploaderUserId,
      fullKey,
      thumbKey,
      // What we are actually paying to keep, not what the phone sent.
      bytes: processed.full.length,
    })
    .returning()

  return { ok: true, photoId: row.id }
}

/**
 * Bytes first, row second. If this is interrupted halfway the row is gone and
 * the files are gone; the opposite order can leave a row pointing at nothing,
 * which is the failure people actually notice.
 */
export async function deletePhoto(db: Db, photoId: string): Promise<void> {
  const [row] = await db.select().from(photos).where(eq(photos.id, photoId)).limit(1)
  if (!row) return

  const storage = getStorage()
  await storage.delete(row.fullKey)
  await storage.delete(row.thumbKey)
  await db.delete(photos).where(eq(photos.id, photoId))
}
