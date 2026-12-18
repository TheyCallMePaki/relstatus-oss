import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { ArchiveList, type ArchivedPanel } from '../ArchiveList'
import { fa } from '@/i18n/fa'

function ok() {
  return vi.fn().mockResolvedValue({ json: async () => ({ ok: true }) })
}

const two: ArchivedPanel[] = [
  { id: 'p1', name: 'ما دوتا' },
  { id: 'p2', name: 'اون یکی' },
]

function renderList(panels: ArchivedPanel[] = two) {
  return render(<ArchiveList dict={fa} panels={panels} />)
}

beforeEach(() => {
  vi.restoreAllMocks()
})

describe('the list', () => {
  it('names what is in the archive', () => {
    renderList()
    expect(screen.getByText('ما دوتا')).toBeInTheDocument()
    expect(screen.getByText('اون یکی')).toBeInTheDocument()
  })

  it('says so when it is empty', () => {
    renderList([])
    expect(screen.getByText(fa.panels.archiveEmpty)).toBeInTheDocument()
  })

  it('has a nameless panel to show too', () => {
    renderList([{ id: 'p3', name: null }])
    expect(screen.getByRole('button', { name: fa.panels.deleteArchive })).toBeInTheDocument()
  })
})

describe('deleting one', () => {
  it('asks before it does anything', () => {
    const fetchMock = ok()
    vi.stubGlobal('fetch', fetchMock)

    renderList()
    fireEvent.click(screen.getAllByRole('button', { name: fa.panels.deleteArchive })[0])

    // There is no undo, so the warning comes before the request, not after.
    expect(screen.getByText(fa.panels.deleteArchiveWarning)).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('deletes the one that was asked about, once it is confirmed', async () => {
    const fetchMock = ok()
    vi.stubGlobal('fetch', fetchMock)

    renderList()
    fireEvent.click(screen.getAllByRole('button', { name: fa.panels.deleteArchive })[1])
    fireEvent.click(screen.getByRole('button', { name: fa.panels.deleteArchiveConfirm }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(fetchMock.mock.calls[0][0]).toBe('/api/archive/p2')
    expect(fetchMock.mock.calls[0][1].method).toBe('DELETE')
  })

  it('takes it off the screen without a reload', async () => {
    vi.stubGlobal('fetch', ok())

    renderList()
    fireEvent.click(screen.getAllByRole('button', { name: fa.panels.deleteArchive })[0])
    fireEvent.click(screen.getByRole('button', { name: fa.panels.deleteArchiveConfirm }))

    await waitFor(() => expect(screen.queryByText('ما دوتا')).not.toBeInTheDocument())
    // And leaves the other one alone.
    expect(screen.getByText('اون یکی')).toBeInTheDocument()
  })

  it('lets someone change their mind, and sends nothing', () => {
    const fetchMock = ok()
    vi.stubGlobal('fetch', fetchMock)

    renderList()
    fireEvent.click(screen.getAllByRole('button', { name: fa.panels.deleteArchive })[0])
    fireEvent.click(screen.getByRole('button', { name: fa.panels.keepArchive }))

    expect(screen.queryByText(fa.panels.deleteArchiveWarning)).not.toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(screen.getByText('ما دوتا')).toBeInTheDocument()
  })

  it('asks about one at a time', () => {
    renderList()
    fireEvent.click(screen.getAllByRole('button', { name: fa.panels.deleteArchive })[0])
    expect(screen.getAllByText(fa.panels.deleteArchiveWarning)).toHaveLength(1)
  })

  it('keeps it on screen and says why, when the server refuses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ json: async () => ({ ok: false, error: 'not_archived' }) }),
    )

    renderList()
    fireEvent.click(screen.getAllByRole('button', { name: fa.panels.deleteArchive })[0])
    fireEvent.click(screen.getByRole('button', { name: fa.panels.deleteArchiveConfirm }))

    await waitFor(() => expect(screen.getByText(fa.invite.not_archived)).toBeInTheDocument())
    // Removing it from the list would claim something happened that did not.
    expect(screen.getByText('ما دوتا')).toBeInTheDocument()
  })
})
