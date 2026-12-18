import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import { TogetherTimer, SetStartDate } from '../TogetherTimer'
import { fa } from '@/i18n/fa'

const NOW = new Date('2026-08-05T12:00:00')

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
})
afterEach(() => {
  vi.useRealTimers()
})

describe('the live counter', () => {
  it('renders once the client has a clock', () => {
    render(<TogetherTimer dict={fa} since={new Date('2023-05-02T10:00:00')} />)
    act(() => {
      vi.advanceTimersByTime(0)
    })
    expect(screen.getByTestId('together-timer')).toBeInTheDocument()
  })

  it('says how long in years, months and days', () => {
    render(<TogetherTimer dict={fa} since={new Date('2023-05-02T12:00:00')} />)
    act(() => {
      vi.advanceTimersByTime(0)
    })
    // 3 years, 3 months, 3 days.
    expect(screen.getByText(/۳ سال/)).toBeInTheDocument()
  })

  it('ticks — the seconds move on their own', () => {
    render(<TogetherTimer dict={fa} since={new Date('2026-08-05T11:00:00')} />)
    act(() => {
      vi.advanceTimersByTime(0)
    })
    const before = screen.getByLabelText(fa.panels.togetherClock).textContent

    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(screen.getByLabelText(fa.panels.togetherClock).textContent).not.toBe(before)
  })

  it('shows the clock left-to-right even in Persian', () => {
    render(<TogetherTimer dict={fa} since={new Date('2026-08-05T09:30:00')} />)
    act(() => {
      vi.advanceTimersByTime(0)
    })
    expect(screen.getByLabelText(fa.panels.togetherClock)).toHaveStyle({ direction: 'ltr' })
  })

  it('accepts a date that arrived from the server as a string', () => {
    render(<TogetherTimer dict={fa} since={'2024-01-01T00:00:00.000Z'} />)
    act(() => {
      vi.advanceTimersByTime(0)
    })
    expect(screen.getByTestId('together-timer')).toBeInTheDocument()
  })
})

describe('before anyone has said when', () => {
  it('asks the question instead of showing a broken counter', () => {
    render(<SetStartDate dict={fa} panelId="p1" />)
    expect(screen.getByText(fa.panels.setStartDate)).toBeInTheDocument()
    expect(screen.queryByTestId('together-timer')).not.toBeInTheDocument()
  })

  it('explains what the date is for', () => {
    render(<SetStartDate dict={fa} panelId="p1" />)
    expect(screen.getByText(fa.panels.startDateHint)).toBeInTheDocument()
  })
})
