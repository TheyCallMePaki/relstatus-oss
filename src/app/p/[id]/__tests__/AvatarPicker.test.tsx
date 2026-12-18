import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { AvatarPicker } from '../AvatarPicker'
import { fa } from '@/i18n/fa'
import { EMPTY_AVATAR, type Avatar } from '@/lib/avatar'

function ok(body: Record<string, unknown> = {}) {
  return vi.fn().mockResolvedValue({ json: async () => ({ ok: true, ...body }) })
}

function renderPicker(initial: Avatar = EMPTY_AVATAR) {
  return render(<AvatarPicker dict={fa} initial={initial} />)
}

/** What the preview is showing, which is what the person believes is saved. */
function shownHair() {
  return screen.getByTestId('avatar-preview').querySelector('[data-part="hair"]')
}

beforeEach(() => {
  vi.restoreAllMocks()
})

describe('the preview', () => {
  it('shows the avatar as it is saved right now', () => {
    renderPicker({ ...EMPTY_AVATAR, hairShape: 'bob', hairColour: 'brown' })
    expect(shownHair()).toHaveAttribute('data-value', 'bob')
  })

  it('renders for someone who has never chosen anything', () => {
    renderPicker()
    expect(screen.getByTestId('avatar-preview').querySelector('svg')).not.toBeNull()
  })
})

describe('choosing a part', () => {
  it('saves that one part, on its own, with no save button', () => {
    const fetchMock = ok({ avatar: { ...EMPTY_AVATAR, hairShape: 'bob' } })
    vi.stubGlobal('fetch', fetchMock)

    renderPicker()
    fireEvent.click(screen.getByRole('button', { name: fa.avatars.values.bob }))

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/avatar')
    expect(init.method).toBe('PUT')
    expect(JSON.parse(init.body)).toEqual({ part: 'hairShape', value: 'bob' })
  })

  it('never sends a user id — whose avatar it is comes from the session', () => {
    const fetchMock = ok({ avatar: EMPTY_AVATAR })
    vi.stubGlobal('fetch', fetchMock)

    renderPicker()
    fireEvent.click(screen.getByRole('button', { name: fa.avatars.values.glasses }))

    expect(fetchMock.mock.calls[0][1].body).not.toMatch(/userId|user_id/)
  })

  it('updates the preview without waiting for a reload', () => {
    vi.stubGlobal('fetch', ok({ avatar: { ...EMPTY_AVATAR, hairShape: 'curly' } }))

    renderPicker()
    fireEvent.click(screen.getByRole('button', { name: fa.avatars.values.curly }))

    // Not after a round trip — now.
    expect(shownHair()).toHaveAttribute('data-value', 'curly')
  })

  it('marks what is already chosen', () => {
    renderPicker({ ...EMPTY_AVATAR, outfit: 'hoodie' })
    expect(screen.getByRole('button', { name: fa.avatars.values.hoodie })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', { name: fa.avatars.values.tee })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('saves each choice by itself', async () => {
    const fetchMock = ok({ avatar: EMPTY_AVATAR })
    vi.stubGlobal('fetch', fetchMock)

    renderPicker()
    fireEvent.click(screen.getByRole('button', { name: fa.avatars.values.bun }))
    fireEvent.click(screen.getByRole('button', { name: fa.avatars.values.scarf }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).part).toBe('hairShape')
    // scarf is headwear now, not an accessory — روسری is not in the same
    // category as earrings.
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).part).toBe('headwear')
  })
})

describe('when the save fails', () => {
  it('puts the preview back and says so', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ json: async () => ({ ok: false, error: 'bad_value' }) }),
    )

    renderPicker({ ...EMPTY_AVATAR, hairShape: 'bob' })
    fireEvent.click(screen.getByRole('button', { name: fa.avatars.values.curly }))

    await waitFor(() => expect(screen.getByText(fa.avatars.errors.bad_value)).toBeInTheDocument())
    // A preview showing a choice that was refused is a lie about what is saved.
    expect(shownHair()).toHaveAttribute('data-value', 'bob')
  })
})
