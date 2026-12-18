import { describe, it, expect, vi, beforeEach } from 'vitest'

/**
 * Routes in this project are thin wrappers over tested services, so most have
 * no test of their own. This one does, because the thing worth proving is a
 * property of the wrapper itself: whose avatar gets redrawn is read from the
 * session and never from the request body.
 */

const saveAvatarPart = vi.fn()

vi.mock('@/db', () => ({ getDb: () => ({}) }))
vi.mock('@/lib/avatar', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/avatar')>()),
  saveAvatarPart: (...args: unknown[]) => saveAvatarPart(...args),
}))

const getCurrentUser = vi.fn()
vi.mock('@/lib/current-user', () => ({ getCurrentUser: () => getCurrentUser() }))

const { PUT } = await import('../route')

async function put(body: unknown) {
  const res = await PUT(
    new Request('http://localhost/api/avatar', { method: 'PUT', body: JSON.stringify(body) }),
  )
  // Every route here infers `| undefined` from how `requireUser` narrows; a
  // handler that answered nothing at all would be a bug worth failing on.
  if (!res) throw new Error('the route answered nothing')
  return res
}

beforeEach(() => {
  saveAvatarPart.mockReset().mockResolvedValue({ ok: true, avatar: { hairShape: 'bob' } })
  getCurrentUser.mockReset().mockResolvedValue({ id: 'sara', locale: 'fa' })
})

describe('PUT /api/avatar', () => {
  it('saves the part for the signed-in user', async () => {
    const res = await put({ part: 'hairShape', value: 'bob' })

    expect(res.status).toBe(200)
    expect(saveAvatarPart).toHaveBeenCalledWith({}, { userId: 'sara', part: 'hairShape', value: 'bob' })
  })

  it('ignores a user id in the body — you cannot redraw your partner', async () => {
    await put({ part: 'hairShape', value: 'bob', userId: 'ali' })

    expect(saveAvatarPart.mock.calls[0][1].userId).toBe('sara')
  })

  it('turns down a signed-out request', async () => {
    getCurrentUser.mockResolvedValue(null)

    const res = await put({ part: 'hairShape', value: 'bob' })

    expect(res.status).toBe(401)
    expect(saveAvatarPart).not.toHaveBeenCalled()
  })

  it('passes the service refusal back rather than inventing its own', async () => {
    saveAvatarPart.mockResolvedValue({ ok: false, error: 'bad_value' })

    const res = await put({ part: 'hairShape', value: 'mohawk' })

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ ok: false, error: 'bad_value' })
  })

  it('refuses a body that is not two strings', async () => {
    const res = await put({ part: 'hairShape' })

    expect(res.status).toBe(400)
    expect(saveAvatarPart).not.toHaveBeenCalled()
  })
})
