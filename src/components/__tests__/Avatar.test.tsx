import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import { Avatar } from '@/components/Avatar'
import { EMPTY_AVATAR, type Avatar as AvatarParts } from '@/lib/avatar'

function parts(over: Partial<AvatarParts> = {}): AvatarParts {
  return { ...EMPTY_AVATAR, ...over }
}

function markup(avatar: AvatarParts) {
  const { container } = render(<Avatar avatar={avatar} />)
  return container.innerHTML
}

describe('Avatar', () => {
  it('renders the base character when every part is null', () => {
    const { container } = render(<Avatar avatar={parts()} />)
    const svg = container.querySelector('svg')

    expect(svg).not.toBeNull()
    // The face is the base: it is there whether or not anything was chosen.
    expect(container.querySelector('[data-part="face"]')).not.toBeNull()
    expect(container.querySelector('[data-part="hair"]')).toBeNull()
    expect(container.querySelector('[data-part="outfit"]')).toBeNull()
    expect(container.querySelector('[data-part="accessory"]')).toBeNull()
  })

  it('draws a chosen hair shape', () => {
    const { container } = render(<Avatar avatar={parts({ hairShape: 'bob' })} />)
    const hair = container.querySelector('[data-part="hair"]')

    expect(hair).not.toBeNull()
    expect(hair).toHaveAttribute('data-value', 'bob')
  })

  it('paints the hair in the chosen colour', () => {
    const { container } = render(
      <Avatar avatar={parts({ hairShape: 'long', hairColour: 'blonde' })} />,
    )
    const blonde = container.querySelector('[data-part="hair"]')!.innerHTML

    const { container: other } = render(
      <Avatar avatar={parts({ hairShape: 'long', hairColour: 'black' })} />,
    )
    expect(other.querySelector('[data-part="hair"]')!.innerHTML).not.toBe(blonde)
  })

  it('draws a chosen outfit and accessory', () => {
    const { container } = render(
      <Avatar avatar={parts({ outfit: 'dress', accessory: 'glasses' })} />,
    )

    expect(container.querySelector('[data-part="outfit"]')).toHaveAttribute('data-value', 'dress')
    expect(container.querySelector('[data-part="accessory"]')).toHaveAttribute(
      'data-value',
      'glasses',
    )
  })

  it('draws headwear, facial hair and a background of its own', () => {
    const { container } = render(
      <Avatar
        avatar={parts({
          headwear: 'scarf',
          facialHair: 'beard',
          background: 'mint',
          hairShape: 'long',
        })}
      />,
    )

    expect(container.querySelector('[data-part="headwear"]')).toHaveAttribute('data-value', 'scarf')
    expect(container.querySelector('[data-part="facialHair"]')).toHaveAttribute(
      'data-value',
      'beard',
    )
    // The background is a fill, not a part group — two avatars side by side on
    // the dashboard should not read as one.
    expect(container.querySelector('circle')).toHaveAttribute('fill', '#d3efe0')
  })

  it('treats "none" as a real choice that draws nothing, on every part that has it', () => {
    const { container } = render(
      <Avatar avatar={parts({ headwear: 'none', facialHair: 'none', accessory: 'none' })} />,
    )

    expect(container.querySelector('[data-part="headwear"]')).toBeNull()
    expect(container.querySelector('[data-part="facialHair"]')).toBeNull()
    expect(container.querySelector('[data-part="accessory"]')).toBeNull()
  })

  it('treats the "none" accessory as nothing to draw', () => {
    const { container } = render(<Avatar avatar={parts({ accessory: 'none' })} />)
    expect(container.querySelector('[data-part="accessory"]')).toBeNull()
  })

  it('falls back to the base character on values it does not know', () => {
    // A part list can shrink, or a row can be older than the code reading it.
    // Neither is a reason to show a broken picture.
    const unknown = markup(
      parts({
        hairShape: 'mohawk',
        hairColour: 'seafoam',
        outfit: 'armour',
        accessory: 'sword',
        headwear: 'crown',
        facialHair: 'mutton chops',
        background: 'chartreuse',
      }),
    )

    expect(unknown).toBe(markup(parts()))
  })

  it('is the same markup for the same parts', () => {
    const chosen = parts({
      hairShape: 'curly',
      hairColour: 'chestnut',
      outfit: 'hoodie',
      accessory: 'glasses',
      headwear: 'beanie',
      facialHair: 'stubble',
      background: 'sand',
    })

    expect(markup(chosen)).toBe(markup(chosen))
  })

  it('has no skin tone anywhere in the output', () => {
    // The spec is explicit: the character is varied by shape and colour, never
    // by skin. Nobody gets told which body they are meant to see themselves in.
    const html = markup(
      parts({
        hairShape: 'bun',
        hairColour: 'red',
        outfit: 'jacket',
        accessory: 'earrings',
        headwear: 'scarf',
        facialHair: 'beard',
        background: 'butter',
      }),
    )

    expect(html).not.toMatch(/skin/i)
    expect(html).not.toMatch(/complexion|tone-/i)
  })

  it('is decorative unless it is given a label', () => {
    const { container: bare } = render(<Avatar avatar={parts()} />)
    expect(bare.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')

    const { container: named } = render(<Avatar avatar={parts()} label="آواتار تو" />)
    const svg = named.querySelector('svg')!
    expect(svg).toHaveAttribute('role', 'img')
    expect(svg).toHaveAttribute('aria-label', 'آواتار تو')
    expect(svg).not.toHaveAttribute('aria-hidden')
  })
})
