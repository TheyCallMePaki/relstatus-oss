import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { PanelSections } from '../PanelSections'
import { fa } from '@/i18n/fa'
import type { Section, SectionState } from '@/lib/entitlement'

const UNENTITLED: Record<Section, SectionState> = {
  journal: 'blurred',
  photos: 'blurred',
  cycle: 'grey',
  dateIdeas: 'live',
  calendar: 'live',
  avatars: 'live',
  birthdays: 'live',
}

const ENTITLED: Record<Section, SectionState> = {
  journal: 'live',
  photos: 'live',
  cycle: 'live',
  dateIdeas: 'live',
  calendar: 'live',
  avatars: 'live',
  birthdays: 'live',
}

function renderSections(sections: Record<Section, SectionState>, counts = { memories: 3 }) {
  return render(<PanelSections dict={fa} sections={sections} counts={counts} partnerName="علی" />)
}

describe('what a person without a subscription sees', () => {
  it('renders every section — the wall is gone', () => {
    renderSections(UNENTITLED)
    for (const name of [fa.sections.journal, fa.sections.photos, fa.sections.cycle]) {
      expect(screen.getByText(name)).toBeInTheDocument()
    }
  })

  it('puts the one subscription line on the sections that are shut', () => {
    renderSections(UNENTITLED)
    expect(screen.getAllByText(fa.billing.needsSubscription).length).toBeGreaterThan(0)
  })

  it('shows the count on a blurred section and never the content', () => {
    const { container } = renderSections(UNENTITLED)
    expect(screen.getAllByText('3 تا نوشته').length).toBeGreaterThan(0)
    expect(container.textContent).not.toContain('lorem')
  })

  it('gives the cycle no preview at all — not even a count', () => {
    renderSections(UNENTITLED)
    const cycle = screen.getByTestId('section-cycle')
    expect(cycle.textContent).toContain(fa.sections.cycle)
    expect(cycle.textContent).toContain(fa.billing.needsSubscription)
    expect(cycle.textContent).not.toContain('3')
  })

  it('leaves the free sections alone', () => {
    renderSections(UNENTITLED)
    const calendar = screen.getByTestId('section-calendar')
    expect(calendar.textContent).not.toContain(fa.billing.needsSubscription)
  })
})

describe('what a subscriber sees', () => {
  it('gets no subscription line anywhere', () => {
    renderSections(ENTITLED)
    expect(screen.queryByText(fa.billing.needsSubscription)).not.toBeInTheDocument()
  })
})
