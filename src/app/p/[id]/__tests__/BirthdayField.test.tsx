import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { BirthdayField } from '../BirthdayField'
import { fa } from '@/i18n/fa'
import { fromJalali } from '@/lib/jalali'

function ok() {
  return vi.fn().mockResolvedValue({ json: async () => ({ ok: true }) })
}

function renderField(birthDate: string | null = null, locale: 'fa' | 'en' = 'fa') {
  return render(<BirthdayField dict={fa} birthDate={birthDate} locale={locale} />)
}

function fill(y: string, m: string, d: string) {
  fireEvent.change(screen.getByLabelText(fa.profile.year), { target: { value: y } })
  fireEvent.change(screen.getByLabelText(fa.profile.month), { target: { value: m } })
  fireEvent.change(screen.getByLabelText(fa.profile.day), { target: { value: d } })
}

beforeEach(() => {
  vi.restoreAllMocks()
})

describe('setting a birthday', () => {
  it('asks in Jalali and stores the Gregorian day', async () => {
    const fetchMock = ok()
    vi.stubGlobal('fetch', fetchMock)

    renderField()
    fill('1375', '1', '23')
    fireEvent.click(screen.getByRole('button', { name: fa.profile.saveBirthday }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    // Farvardin 23rd, 1375 — nobody should have to convert their own birthday.
    expect(body.birthDate).toBe(fromJalali(1375, 1, 23).toISOString().slice(0, 10))
  })

  it('accepts Persian digits, because that is what a Persian keyboard types', async () => {
    const fetchMock = ok()
    vi.stubGlobal('fetch', fetchMock)

    renderField()
    fill('۱۳۷۵', '۱', '۲۳')
    fireEvent.click(screen.getByRole('button', { name: fa.profile.saveBirthday }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).birthDate).toBe(
      fromJalali(1375, 1, 23).toISOString().slice(0, 10),
    )
  })

  it('shows a birthday that is already saved', () => {
    // 1996-04-12 is 24 Farvardin 1375.
    renderField('1996-04-12')
    expect(screen.getByLabelText(fa.profile.year)).toHaveValue('1375')
    expect(screen.getByLabelText(fa.profile.month)).toHaveValue('1')
    expect(screen.getByLabelText(fa.profile.day)).toHaveValue('24')
  })

  it('says why a day that does not exist was refused, and sends nothing', () => {
    const fetchMock = ok()
    vi.stubGlobal('fetch', fetchMock)

    renderField()
    fill('1375', '13', '40')
    fireEvent.click(screen.getByRole('button', { name: fa.profile.saveBirthday }))

    expect(screen.getByText(fa.profile.errors.invalid_birth_date)).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('will not save half a date', () => {
    const fetchMock = ok()
    vi.stubGlobal('fetch', fetchMock)

    renderField()
    fill('1375', '', '')
    fireEvent.click(screen.getByRole('button', { name: fa.profile.saveBirthday }))

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('lets someone take it back out again', async () => {
    const fetchMock = ok()
    vi.stubGlobal('fetch', fetchMock)

    renderField('1996-04-12')
    fireEvent.click(screen.getByRole('button', { name: fa.profile.clearBirthday }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).birthDate).toBeNull()
  })

  it('offers nothing to clear when there is nothing saved', () => {
    renderField()
    expect(
      screen.queryByRole('button', { name: fa.profile.clearBirthday }),
    ).not.toBeInTheDocument()
  })

  it('says what the birthday is actually for', () => {
    renderField()
    expect(screen.getByText(fa.profile.birthdayNote)).toBeInTheDocument()
  })
})
