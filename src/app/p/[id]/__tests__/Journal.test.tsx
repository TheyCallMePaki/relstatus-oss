import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { Journal } from '../Journal'
import { fa } from '@/i18n/fa'
import type { JournalEntry } from '@/lib/journal-service'

const entry = (over: Partial<JournalEntry> = {}): JournalEntry => ({
  id: 'e1',
  authorUserId: 'sara',
  body: 'امروز رفتیم دریا',
  photoId: null,
  deleted: false,
  edited: false,
  createdAt: new Date('2026-08-05T10:00:00Z'),
  ...over,
})

function renderJournal(over: Partial<Parameters<typeof Journal>[0]> = {}) {
  return render(
    <Journal
      dict={fa}
      panelId="p1"
      meId="sara"
      canWrite
      initial={{ entries: [entry()], hasMore: false }}
      {...over}
    />,
  )
}

beforeEach(() => {
  vi.restoreAllMocks()
})

describe('what a member sees', () => {
  it('shows the entries it was given', () => {
    renderJournal()
    expect(screen.getByText('امروز رفتیم دریا')).toBeInTheDocument()
  })

  it('shows the composer to someone who may write', () => {
    renderJournal()
    expect(screen.getByPlaceholderText(fa.journal.placeholder)).toBeInTheDocument()
  })

  it('hides the composer when they may not write', () => {
    renderJournal({ canWrite: false })
    expect(screen.queryByPlaceholderText(fa.journal.placeholder)).not.toBeInTheDocument()
  })

  it('says so warmly when the journal is empty', () => {
    renderJournal({ initial: { entries: [], hasMore: false } })
    expect(screen.getByText(fa.journal.empty)).toBeInTheDocument()
  })

  it('puts the privacy line under the photo button, where the hesitation is', () => {
    renderJournal()
    expect(screen.getByText(fa.photos.privacyNote)).toBeInTheDocument()
  })
})

describe('a deleted entry', () => {
  it('shows the marker instead of the words', () => {
    renderJournal({ initial: { entries: [entry({ deleted: true, body: null })], hasMore: false } })
    expect(screen.getByText(fa.journal.deleted)).toBeInTheDocument()
  })

  it('offers no edit or delete on something already gone', () => {
    renderJournal({ initial: { entries: [entry({ deleted: true, body: null })], hasMore: false } })
    expect(screen.queryByRole('button', { name: fa.journal.edit })).not.toBeInTheDocument()
  })
})

describe('whose entry it is', () => {
  it('offers edit and delete on your own', () => {
    renderJournal()
    expect(screen.getByRole('button', { name: fa.journal.edit })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: fa.journal.delete })).toBeInTheDocument()
  })

  it("offers neither on your partner's — you cannot take back their words", () => {
    renderJournal({ initial: { entries: [entry({ authorUserId: 'ali' })], hasMore: false } })
    expect(screen.queryByRole('button', { name: fa.journal.edit })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: fa.journal.delete })).not.toBeInTheDocument()
  })

  it('marks an edited entry so nothing changes silently', () => {
    renderJournal({ initial: { entries: [entry({ edited: true })], hasMore: false } })
    expect(screen.getByText(fa.journal.edited)).toBeInTheDocument()
  })
})

describe('show more', () => {
  it('hides the button when there is nothing behind this page', () => {
    renderJournal()
    expect(screen.queryByRole('button', { name: fa.journal.showMore })).not.toBeInTheDocument()
  })

  it('shows the button when there is more', () => {
    renderJournal({ initial: { entries: [entry()], hasMore: true } })
    expect(screen.getByRole('button', { name: fa.journal.showMore })).toBeInTheDocument()
  })

  it('appends the next page instead of replacing what is on screen', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        json: async () => ({
          ok: true,
          entries: [entry({ id: 'e2', body: 'قبلی‌تر' })],
          hasMore: false,
        }),
      }),
    )

    renderJournal({ initial: { entries: [entry()], hasMore: true } })
    fireEvent.click(screen.getByRole('button', { name: fa.journal.showMore }))

    await waitFor(() => expect(screen.getByText('قبلی‌تر')).toBeInTheDocument())
    expect(screen.getByText('امروز رفتیم دریا')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: fa.journal.showMore })).not.toBeInTheDocument()
  })

  it('asks for what is older than the last entry it already has', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      json: async () => ({ ok: true, entries: [], hasMore: false }),
    })
    vi.stubGlobal('fetch', fetchMock)

    renderJournal({ initial: { entries: [entry({ id: 'oldest-on-screen' })], hasMore: true } })
    fireEvent.click(screen.getByRole('button', { name: fa.journal.showMore }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(String(fetchMock.mock.calls[0][0])).toContain('before=oldest-on-screen')
  })
})
