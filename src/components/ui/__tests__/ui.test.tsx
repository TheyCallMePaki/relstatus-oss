import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { OtpInput } from '@/components/ui/OtpInput'

describe('Button', () => {
  it('renders its label', () => {
    render(<Button>بریم</Button>)
    expect(screen.getByRole('button', { name: 'بریم' })).toBeInTheDocument()
  })

  it('is disabled while loading', () => {
    render(<Button loading>بریم</Button>)
    expect(screen.getByRole('button')).toBeDisabled()
  })
})

describe('Input', () => {
  it('associates its label', () => {
    render(<Input label="شماره موبایلت" value="" onChange={() => {}} />)
    expect(screen.getByLabelText('شماره موبایلت')).toBeInTheDocument()
  })

  it('shows an error message', () => {
    render(
      <Input label="شماره موبایلت" value="" onChange={() => {}} error="این شماره درست نیست" />,
    )
    expect(screen.getByText('این شماره درست نیست')).toBeInTheDocument()
  })
})

describe('OtpInput', () => {
  it('displays Latin digits', () => {
    render(<OtpInput value="123456" onChange={() => {}} />)
    expect(screen.getByRole('textbox')).toHaveValue('123456')
  })

  it('accepts Arabic-Indic digits too', () => {
    const onChange = vi.fn()
    render(<OtpInput value="" onChange={onChange} />)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '٤٥٦' } })
    expect(onChange).toHaveBeenCalledWith('456')
  })

  it('emits Latin digits when the user types Persian', () => {
    const onChange = vi.fn()
    render(<OtpInput value="" onChange={onChange} />)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '۱۲۳' } })
    expect(onChange).toHaveBeenCalledWith('123')
  })

  it('ignores non-digits and respects the length cap', () => {
    const onChange = vi.fn()
    render(<OtpInput value="" onChange={onChange} />)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'a1b2c3d4e5f6g7' } })
    expect(onChange).toHaveBeenCalledWith('123456')
  })
})
