import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { SettingsPanel } from '../SettingsPanel'
import { fa } from '@/i18n/fa'

function ok() {
  return vi.fn().mockResolvedValue({ json: async () => ({ ok: true }) })
}

function renderPanel(over: Partial<Parameters<typeof SettingsPanel>[0]> = {}) {
  return render(
    <SettingsPanel dict={fa} locale="fa" theme="auto" soundMuted={false} {...over} />,
  )
}

beforeEach(() => {
  vi.restoreAllMocks()
})

describe('appearance', () => {
  it('shows which theme is on', () => {
    renderPanel({ theme: 'dark' })
    expect(screen.getByRole('button', { name: fa.settings.themeDark })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', { name: fa.settings.themeAuto })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('saves a theme on the tap', async () => {
    const fetchMock = ok()
    vi.stubGlobal('fetch', fetchMock)

    renderPanel()
    fireEvent.click(screen.getByRole('button', { name: fa.settings.themeLight }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(fetchMock.mock.calls[0][0]).toBe('/api/settings')
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ theme: 'light' })
  })
})

describe('language', () => {
  it('saves the language', async () => {
    const fetchMock = ok()
    vi.stubGlobal('fetch', fetchMock)

    renderPanel()
    fireEvent.click(screen.getByRole('button', { name: fa.settings.english }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ locale: 'en' })
  })
})

describe('sound', () => {
  it('turns the sounds off, and back on again', async () => {
    const fetchMock = ok()
    vi.stubGlobal('fetch', fetchMock)

    renderPanel()
    const toggle = screen.getByRole('switch', { name: fa.settings.sounds })
    expect(toggle).toHaveAttribute('aria-checked', 'true')

    fireEvent.click(toggle)
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ soundMuted: true })

    // A mute toggle that only mutes is a trap.
    fireEvent.click(screen.getByRole('switch', { name: fa.settings.sounds }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ soundMuted: false })
  })

  it('starts from what was saved', () => {
    renderPanel({ soundMuted: true })
    expect(screen.getByRole('switch', { name: fa.settings.sounds })).toHaveAttribute(
      'aria-checked',
      'false',
    )
  })

  it('says the sounds are not built yet rather than pretending', () => {
    renderPanel()
    expect(screen.getByText(fa.settings.soundsNote)).toBeInTheDocument()
  })
})

describe('signing out', () => {
  it('ends the session and does not ask twice', async () => {
    const fetchMock = ok()
    vi.stubGlobal('fetch', fetchMock)

    renderPanel()
    fireEvent.click(screen.getByRole('button', { name: fa.settings.logout }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(fetchMock.mock.calls[0][0]).toBe('/api/auth/logout')
    expect(fetchMock.mock.calls[0][1].method).toBe('POST')
  })
})

describe('deleting an account', () => {
  it('does not pretend to offer it yet', () => {
    // The flow is settled — one warm question, one matching offer, then the
    // door opens — but it needs the ticket queue first. A dead button here
    // would be worse than no button.
    // "خروج از حساب" is here; deleting one is not, and must not look like it is.
    renderPanel()
    expect(screen.queryByText(/حذف حساب|پاک کردن حساب/)).not.toBeInTheDocument()
  })
})
