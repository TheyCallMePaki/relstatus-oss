import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { Calendar } from '../Calendar'
import { fa } from '@/i18n/fa'
import { fromJalali } from '@/lib/jalali'
import type { CalendarEvent, Birthday } from '@/lib/calendar-service'

const event = (over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: 'ev1',
  createdByUserId: 'sara',
  title: 'شام جمعه',
  at: fromJalali(1405, 5, 10),
  kind: 'plan',
  remindMinutesBefore: null,
  ...over,
})

const birthday = (over: Partial<Birthday> = {}): Birthday => ({
  userId: 'ali',
  nickname: 'علی',
  jd: 20,
  turning: 30,
  ...over,
})

function renderCalendar(over: Partial<Parameters<typeof Calendar>[0]> = {}) {
  return render(
    <Calendar
      dict={fa}
      panelId="p1"
      canWrite
      initialYear={1405}
      initialMonth={5}
      initial={{ events: [event()], birthdays: [] }}
      {...over}
    />,
  )
}

beforeEach(() => {
  vi.restoreAllMocks()
})

describe('the month', () => {
  it('names the month and year', () => {
    renderCalendar()
    expect(screen.getByText(/مرداد/)).toBeInTheDocument()
  })

  it('starts the week on Saturday', () => {
    renderCalendar()
    expect(screen.getAllByRole('columnheader')[0].textContent).toBe('ش')
  })

  it('lays out every day of the month', () => {
    renderCalendar()
    // Mordad has 31 days.
    expect(screen.getByText('۳۱')).toBeInTheDocument()
  })

  it('shows the plans in it', () => {
    renderCalendar()
    expect(screen.getByText('شام جمعه')).toBeInTheDocument()
  })

  it('says so plainly when the month is empty', () => {
    renderCalendar({ initial: { events: [], birthdays: [] } })
    expect(screen.getByText(fa.calendar.noPlans)).toBeInTheDocument()
  })
})

describe('birthdays', () => {
  it('names whose birthday it is', () => {
    renderCalendar({ initial: { events: [], birthdays: [birthday()] } })
    expect(screen.getByText(/علی/)).toBeInTheDocument()
  })

  it('counts as something happening, so the month is not "empty"', () => {
    renderCalendar({ initial: { events: [], birthdays: [birthday()] } })
    expect(screen.queryByText(fa.calendar.noPlans)).not.toBeInTheDocument()
  })
})

describe('who may add a plan', () => {
  it('shows the composer to someone who may write', () => {
    renderCalendar()
    expect(screen.getByPlaceholderText(fa.calendar.title)).toBeInTheDocument()
  })

  it('hides it when they may not — viewing stays free', () => {
    renderCalendar({ canWrite: false })
    expect(screen.queryByPlaceholderText(fa.calendar.title)).not.toBeInTheDocument()
    // The month itself is still there.
    expect(screen.getByText('شام جمعه')).toBeInTheDocument()
  })

  it('offers a reminder, defaulting to none', () => {
    renderCalendar()
    const select = screen.getByLabelText(fa.calendar.remindMe) as HTMLSelectElement
    expect(select.value).toBe('')
  })
})

describe('moving between months', () => {
  it('asks the server for the next month', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      json: async () => ({ ok: true, events: [], birthdays: [] }),
    })
    vi.stubGlobal('fetch', fetchMock)

    renderCalendar()
    fireEvent.click(screen.getByLabelText(fa.calendar.nextMonth))

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(String(fetchMock.mock.calls[0][0])).toContain('jm=6')
  })

  it('rolls into the next year past Esfand', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      json: async () => ({ ok: true, events: [], birthdays: [] }),
    })
    vi.stubGlobal('fetch', fetchMock)

    renderCalendar({ initialMonth: 12 })
    fireEvent.click(screen.getByLabelText(fa.calendar.nextMonth))

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    const url = String(fetchMock.mock.calls[0][0])
    expect(url).toContain('jy=1406')
    expect(url).toContain('jm=1')
  })

  it('rolls back into the previous year before Farvardin', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      json: async () => ({ ok: true, events: [], birthdays: [] }),
    })
    vi.stubGlobal('fetch', fetchMock)

    renderCalendar({ initialMonth: 1 })
    fireEvent.click(screen.getByLabelText(fa.calendar.prevMonth))

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    const url = String(fetchMock.mock.calls[0][0])
    expect(url).toContain('jy=1404')
    expect(url).toContain('jm=12')
  })
})

describe('what the days look like', () => {
  it('greys out days before the panel existed — their calendar starts when they do', () => {
    renderCalendar({
      initial: { events: [], birthdays: [] },
      panelStartedAt: fromJalali(1405, 5, 15),
    })
    // The 1st is before the panel started; the 20th is after.
    expect(screen.getByText('۱').className).toContain('var(--border)')
    expect(screen.getByText('۲۰').className).not.toContain('var(--border)')
  })

  it('gives a day with nothing on it a quiet surface, not nothing', () => {
    renderCalendar({ initial: { events: [], birthdays: [] } })
    expect(screen.getByText('۲۵').className).toContain('var(--surface)')
  })

  it('tints a day that has something on it', () => {
    renderCalendar()
    // The seeded event is on Mordad 10. The number appears twice — once in the
    // grid, once beside the event in the list below it — so take the grid one.
    expect(screen.getAllByText('۱۰')[0].className).toContain('accent-soft')
  })

  it('paints today in the accent — the one bright thing on the grid', () => {
    vi.setSystemTime(fromJalali(1405, 5, 7))
    renderCalendar({ initial: { events: [], birthdays: [] } })
    expect(screen.getByText('۷').className).toContain('bg-[var(--accent)]')
    vi.useRealTimers()
  })
})
