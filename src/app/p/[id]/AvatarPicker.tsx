'use client'

import { useState, type ReactNode } from 'react'
import { Avatar, BACKGROUND_HEX, HAIR_HEX } from '@/components/Avatar'
import type { Dictionary } from '@/i18n'
import {
  ACCESSORIES,
  BACKGROUNDS,
  FACIAL_HAIR,
  HAIR_COLOURS,
  HAIR_SHAPES,
  HEADWEAR,
  OUTFITS,
  type Avatar as AvatarParts,
  type AvatarPart,
} from '@/lib/avatar'

/**
 * Build your own face.
 *
 * Every choice saves on click. There is no save button because there is nothing
 * to commit — each part is its own row-column, so a person who picks a hair
 * shape and closes the tab keeps the hair shape. A save button here would
 * promise an all-or-nothing that does not exist.
 *
 * It is yours only. The route takes the user id from the session, so there is
 * no shape of request this component could send that would touch a partner's
 * avatar.
 */
export function AvatarPicker({ dict, initial }: { dict: Dictionary; initial: AvatarParts }) {
  const [avatar, setAvatar] = useState(initial)
  const [error, setError] = useState<string | null>(null)

  const names = dict.avatars.values as unknown as Record<string, string>
  const errors = dict.avatars.errors as unknown as Record<string, string>

  async function choose(part: AvatarPart, value: string) {
    const before = avatar
    // Optimistic: the point of a picker is that the face changes as you tap.
    setAvatar({ ...avatar, [part]: value })
    setError(null)

    const res = await fetch('/api/avatar', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ part, value }),
    })
    const data = await res.json().catch(() => ({ ok: false, error: 'generic' }))

    if (!data.ok) {
      // Put it back. A preview showing a choice the server refused is a lie
      // about what is saved.
      setAvatar(before)
      setError(errors[data.error] ?? errors.generic)
      return
    }
    if (data.avatar) setAvatar(data.avatar)
  }

  const mini = (over: Partial<AvatarParts>) => (
    <Avatar avatar={{ ...avatar, ...over }} size={44} />
  )

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-4">
        <div data-testid="avatar-preview">
          <Avatar avatar={avatar} size={112} label={dict.avatars.mine} />
        </div>
        <p className="text-sm text-[var(--muted)]">{dict.avatars.hint}</p>
      </div>

      {error && <p className="text-sm text-[var(--accent)]">{error}</p>}

      <Row
        chosen={avatar.hairShape}
        names={names}
        onChoose={(value) => choose('hairShape', value)}
        label={dict.avatars.hairShape}
        options={HAIR_SHAPES}
        preview={(value) => mini({ hairShape: value })}
      />

      <Row
        chosen={avatar.hairColour}
        names={names}
        onChoose={(value) => choose('hairColour', value)}
        label={dict.avatars.hairColour}
        options={HAIR_COLOURS}
        preview={(value) => (
          // A dot, not a whole head: the shape is not what is being chosen here.
          <span
            aria-hidden
            className="block size-9 rounded-full"
            style={{ background: HAIR_HEX[value] }}
          />
        )}
      />

      <Row
        chosen={avatar.outfit}
        names={names}
        onChoose={(value) => choose('outfit', value)}
        label={dict.avatars.outfit}
        options={OUTFITS}
        preview={(value) => mini({ outfit: value })}
      />

      <Row
        chosen={avatar.headwear}
        names={names}
        onChoose={(value) => choose('headwear', value)}
        label={dict.avatars.headwear}
        options={HEADWEAR}
        preview={(value) => mini({ headwear: value })}
      />

      <Row
        chosen={avatar.facialHair}
        names={names}
        onChoose={(value) => choose('facialHair', value)}
        label={dict.avatars.facialHair}
        options={FACIAL_HAIR}
        preview={(value) => mini({ facialHair: value })}
      />

      <Row
        chosen={avatar.accessory}
        names={names}
        onChoose={(value) => choose('accessory', value)}
        label={dict.avatars.accessory}
        options={ACCESSORIES}
        preview={(value) => mini({ accessory: value })}
      />

      <Row
        chosen={avatar.background}
        names={names}
        onChoose={(value) => choose('background', value)}
        label={dict.avatars.background}
        options={BACKGROUNDS}
        preview={(value) => (
          <span
            aria-hidden
            className="block size-9 rounded-full"
            style={{ background: BACKGROUND_HEX[value] }}
          />
        )}
      />
    </div>
  )
}

/**
 * One row of choices.
 *
 * Defined out here rather than inside the picker: a component declared during
 * render is a new type on every render, so React unmounts and remounts these
 * buttons every time a part changes — which throws away keyboard focus right
 * after somebody used the keyboard to choose.
 */
function Row({
  label,
  options,
  chosen,
  names,
  onChoose,
  preview,
}: {
  label: string
  options: readonly string[]
  chosen: string | null
  names: Record<string, string>
  onChoose: (value: string) => void
  /** What one option looks like on its own, so nobody reads a word and guesses. */
  preview: (value: string) => ReactNode
}) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm text-[var(--muted)]">{label}</span>
      <div className="flex flex-wrap gap-2">
        {options.map((value) => {
          const isChosen = chosen === value
          return (
            <button
              key={value}
              type="button"
              aria-label={names[value] ?? value}
              aria-pressed={isChosen}
              onClick={() => onChoose(value)}
              className={`rounded-[var(--radius-cute)] p-1 transition active:scale-[0.96] ${
                isChosen ? 'bg-[var(--accent-soft)] ring-2 ring-[var(--accent)]' : 'bg-[var(--bg)]'
              }`}
            >
              {preview(value)}
            </button>
          )
        })}
      </div>
    </div>
  )
}
