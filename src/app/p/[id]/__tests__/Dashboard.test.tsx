import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Dashboard } from '../Dashboard'
import { fa } from '@/i18n/fa'
import { EMPTY_AVATAR } from '@/lib/avatar'
import type { Dashboard as DashboardData } from '@/lib/activity'

const people = [
  { userId: 'sara', nickname: 'سارا', avatar: { ...EMPTY_AVATAR, hairShape: 'long' }, isMe: true },
  { userId: 'ali', nickname: 'علی', avatar: { ...EMPTY_AVATAR, outfit: 'tee' }, isMe: false },
]

function data(over: Partial<DashboardData> = {}): DashboardData {
  return {
    daysTogether: 120,
    nextPlan: null,
    latestEntry: null,
    memories: 0,
    people,
    ...over,
  }
}

function renderDashboard(over: Partial<DashboardData> = {}) {
  return render(<Dashboard dict={fa} data={data(over)} locale="fa" />)
}

describe('the people', () => {
  it('shows both faces and both names', () => {
    const { container } = renderDashboard()

    expect(container.querySelectorAll('svg')).toHaveLength(2)
    expect(screen.getByText('سارا')).toBeInTheDocument()
    expect(screen.getByText('علی')).toBeInTheDocument()
  })

  it('renders a panel that is still waiting for a partner', () => {
    const { container } = renderDashboard({ people: [people[0]] })
    expect(container.querySelectorAll('svg')).toHaveLength(1)
  })
})

describe('the next plan', () => {
  it('names it and dates it', () => {
    renderDashboard({
      nextPlan: { id: 'ev1', title: 'سینما فردا', at: new Date('2026-08-20T18:00:00Z') },
    })

    expect(screen.getByText('سینما فردا')).toBeInTheDocument()
    // Jalali for fa, formatted on the server, Latin digits.
    expect(screen.getByText(/1405/)).toBeInTheDocument()
  })

  it('says so warmly when nothing is coming', () => {
    renderDashboard()
    expect(screen.getByText(fa.dashboard.noPlans)).toBeInTheDocument()
  })
})

describe('the latest memory', () => {
  it('shows the words when they were sent down', () => {
    renderDashboard({
      latestEntry: {
        id: 'e1',
        authorUserId: 'ali',
        body: 'امروز خیلی خوب بود',
        createdAt: new Date('2026-08-05T10:00:00Z'),
      },
      memories: 3,
    })

    expect(screen.getByText('امروز خیلی خوب بود')).toBeInTheDocument()
  })

  it('shows the count and asks, when the words were withheld', () => {
    renderDashboard({ latestEntry: null, memories: 3 })

    expect(screen.getByText(/3/)).toBeInTheDocument()
    expect(screen.getByText(fa.billing.needsSubscription)).toBeInTheDocument()
  })

  it('says the journal is empty rather than showing a locked look', () => {
    // Nothing written yet is not the same as nothing you may read.
    renderDashboard({ latestEntry: null, memories: 0 })

    expect(screen.getByText(fa.dashboard.noMemories)).toBeInTheDocument()
    expect(screen.queryByText(fa.billing.needsSubscription)).not.toBeInTheDocument()
  })
})
