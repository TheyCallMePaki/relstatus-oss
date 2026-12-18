import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { Cycle } from '../Cycle'
import { fa } from '@/i18n/fa'
import type { Cycle as CycleData } from '@/lib/cycle-service'

const SARA = 'sara'
const ALI = 'ali'

function period(over: Partial<CycleData['current']> = {}) {
  return {
    id: 'p1',
    startedOn: '2026-08-01',
    endedOn: null,
    notes: [],
    ...over,
  } as NonNullable<CycleData['current']>
}

function data(over: Partial<CycleData> = {}): CycleData {
  return { visible: true, current: null, past: [], ...over }
}

function renderHers(over: Partial<CycleData> = {}) {
  return render(
    <Cycle dict={fa} panelId="pan1" meId={SARA} isFemale canWrite cycle={data(over)} locale="fa" />,
  )
}

function renderHis(over: Partial<CycleData> = {}) {
  return render(
    <Cycle
      dict={fa}
      panelId="pan1"
      meId={ALI}
      isFemale={false}
      canWrite
      cycle={data(over)}
      locale="fa"
    />,
  )
}

beforeEach(() => {
  vi.restoreAllMocks()
})

describe('her view', () => {
  it('offers to log a period when nothing is open', () => {
    renderHers()
    expect(screen.getByRole('button', { name: fa.cycle.logStart })).toBeInTheDocument()
    expect(screen.getByText(fa.cycle.emptyHers)).toBeInTheDocument()
  })

  it('offers to end the one that is open', () => {
    renderHers({ current: period() })
    expect(screen.getByRole('button', { name: fa.cycle.logEnd })).toBeInTheDocument()
  })

  it('logs today without asking her to type a date', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue({ json: async () => ({ ok: true, period: period() }) })
    vi.stubGlobal('fetch', fetchMock)

    renderHers()
    fireEvent.click(screen.getByRole('button', { name: fa.cycle.logStart }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    // A day, in Tehran — not an instant, and not typed by hand.
    expect(body.startedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('does not show her the explainer written for him', () => {
    renderHers({ current: period() })
    expect(screen.queryByText(fa.cycle.guideTitle)).not.toBeInTheDocument()
  })
})

describe('his view', () => {
  it('never offers to log anything', () => {
    renderHis({ current: period() })
    expect(screen.queryByRole('button', { name: fa.cycle.logStart })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: fa.cycle.logEnd })).not.toBeInTheDocument()
  })

  it('gets an honest empty state before she has logged anything', () => {
    renderHis()
    expect(screen.getByText(fa.cycle.emptyHis)).toBeInTheDocument()
  })

  it('gets the guide', () => {
    renderHis()
    expect(screen.getByText(fa.cycle.guideTitle)).toBeInTheDocument()
    expect(screen.getByText(fa.cycle.guide1)).toBeInTheDocument()
  })

  it('can only reply once she has written something', () => {
    renderHis({ current: period() })
    expect(screen.queryByPlaceholderText(fa.cycle.replyPlaceholder)).not.toBeInTheDocument()

    renderHis({
      current: period({
        notes: [
          {
            id: 'n1',
            authorUserId: SARA,
            body: 'کمرم درد می‌کنه',
            deleted: false,
            createdAt: new Date('2026-08-01T10:00:00Z'),
          },
        ],
      }),
    })
    expect(screen.getByPlaceholderText(fa.cycle.replyPlaceholder)).toBeInTheDocument()
  })
})

describe('the thread', () => {
  const withNotes = {
    current: period({
      notes: [
        {
          id: 'n1',
          authorUserId: SARA,
          body: 'حالم بده',
          deleted: false,
          createdAt: new Date('2026-08-01T10:00:00Z'),
        },
        {
          id: 'n2',
          authorUserId: ALI,
          body: 'کنارتم',
          deleted: false,
          createdAt: new Date('2026-08-01T11:00:00Z'),
        },
        {
          id: 'n3',
          authorUserId: SARA,
          body: null,
          deleted: true,
          createdAt: new Date('2026-08-01T12:00:00Z'),
        },
      ],
    }),
  }

  it('shows both sides of it', () => {
    renderHers(withNotes)
    expect(screen.getByText('حالم بده')).toBeInTheDocument()
    expect(screen.getByText('کنارتم')).toBeInTheDocument()
  })

  it('leaves a marker where something was removed', () => {
    renderHers(withNotes)
    expect(screen.getByText(fa.cycle.deleted)).toBeInTheDocument()
  })

  it('offers delete on your own words only', () => {
    renderHers(withNotes)
    // Her own live note, and not his.
    expect(screen.getAllByRole('button', { name: fa.cycle.delete })).toHaveLength(1)
  })
})

describe('past periods', () => {
  it('keeps them behind a tap, as quiet context', () => {
    renderHis({
      current: null,
      past: [period({ id: 'old', startedOn: '2026-06-24', endedOn: '2026-06-29' })],
    })

    // Not on the front of the screen: a summary you have to open.
    expect(screen.getByText(fa.cycle.showPast)).toBeInTheDocument()
  })

  it('does not offer the tap when there is nothing behind it', () => {
    renderHis()
    expect(screen.queryByText(fa.cycle.showPast)).not.toBeInTheDocument()
  })
})

describe('when the section is not visible', () => {
  it('renders no dates and no notes at all', () => {
    const { container } = render(
      <Cycle
        dict={fa}
        panelId="pan1"
        meId={ALI}
        isFemale={false}
        canWrite={false}
        cycle={{ visible: false, current: null, past: [] }}
        locale="fa"
      />,
    )

    // The grey block is PanelSections' job; this component draws nothing.
    expect(container).toBeEmptyDOMElement()
  })
})
