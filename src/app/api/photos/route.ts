import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { requireUser } from '@/lib/api-auth'
import { storePhoto } from '@/lib/photo-service'
import { MAX_UPLOAD_BYTES } from '@/lib/images'

/**
 * Upload one image and get an id back. The id is then attached to whatever
 * needs it — a journal entry today, prize proof later.
 *
 * The size cap is checked here as well as in the pipeline so a 50 MB body is
 * refused before it is read into a Buffer.
 */
export async function POST(req: Request) {
  const auth = await requireUser()
  if ('response' in auth) return auth.response

  const declared = Number(req.headers.get('content-length') ?? 0)
  if (declared > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ ok: false, error: 'too_large' }, { status: 413 })
  }

  const form = await req.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, error: 'not_an_image' }, { status: 400 })
  }

  const result = await storePhoto(getDb(), {
    uploaderUserId: auth.user.id,
    bytes: Buffer.from(await file.arrayBuffer()),
    mime: file.type,
  })

  return NextResponse.json(result, { status: result.ok ? 200 : 400 })
}
