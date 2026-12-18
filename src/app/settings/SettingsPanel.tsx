'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import type { Dictionary, Locale } from '@/i18n'
import type { ThemePreference } from '@/lib/theme'

/**
 * Settings: language, appearance, sound.
 *
 * Every change saves on the tap, like the avatar picker — none of these are
 * part of a bigger form, so a save button would only add a step.
 *
 * Language and theme are also mirrored onto cookies by the route, so the very
 * first server render after a reload is already right rather than flashing the
 * old one. That is why the page reloads after those two and not after the mute.
 *
 * **Account deletion is deliberately not here yet.** The flow is settled — one
 * warm question, one matching offer, then the door opens, no second guilt trip —
 * but it needs the support-ticket queue first, and a dead button on this screen
 * would be worse than no button.
 */
export function SettingsPanel({
  dict,
  locale,
  theme,
  soundMuted,
}: {
  dict: Dictionary
  locale: Locale
  theme: ThemePreference
  soundMuted: boolean
}) {
  const [current, setCurrent] = useState({ locale, theme, soundMuted })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const errors = dict.settings.errors as unknown as Record<string, string>

  async function save(patch: Record<string, unknown>, reload = false) {
    const before = current
    setCurrent({ ...current, ...patch })
    setBusy(true)
    setError(null)
    setSaved(false)

    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })
    const data = await res.json().catch(() => ({ ok: false, error: 'generic' }))
    setBusy(false)

    if (!data.ok) {
      setCurrent(before)
      return setError(errors[data.error] ?? errors.generic)
    }
    setSaved(true)
    // The whole page is rendered in this language and this theme, server-side.
    if (reload) window.location.reload()
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    window.location.href = '/login'
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl">{dict.settings.title}</h1>

      {error && <p className="text-sm text-[var(--accent)]">{error}</p>}
      {saved && !error && <p className="text-sm text-[var(--muted)]">{dict.settings.saved}</p>}

      <Card>
        <div className="flex flex-col gap-3">
          <span className="text-sm text-[var(--muted)]">{dict.settings.language}</span>
          <div className="flex flex-wrap gap-2">
            <Choice
              label={dict.settings.persian}
              chosen={current.locale === 'fa'}
              onChoose={() => save({ locale: 'fa' }, true)}
            />
            <Choice
              label={dict.settings.english}
              chosen={current.locale === 'en'}
              onChoose={() => save({ locale: 'en' }, true)}
            />
          </div>
        </div>
      </Card>

      <Card>
        <div className="flex flex-col gap-3">
          <span className="text-sm text-[var(--muted)]">{dict.settings.theme}</span>
          <div className="flex flex-col gap-2">
            <Choice
              label={dict.settings.themeAuto}
              chosen={current.theme === 'auto'}
              onChoose={() => save({ theme: 'auto' }, true)}
            />
            <Choice
              label={dict.settings.themeLight}
              chosen={current.theme === 'light'}
              onChoose={() => save({ theme: 'light' }, true)}
            />
            <Choice
              label={dict.settings.themeDark}
              chosen={current.theme === 'dark'}
              onChoose={() => save({ theme: 'dark' }, true)}
            />
          </div>
        </div>
      </Card>

      <Card>
        <div className="flex flex-col gap-2">
          <button
            role="switch"
            aria-label={dict.settings.sounds}
            aria-checked={!current.soundMuted}
            onClick={() => save({ soundMuted: !current.soundMuted })}
            className="flex items-center justify-between gap-4 text-start"
          >
            <span>{dict.settings.sounds}</span>
            <span
              aria-hidden
              className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition ${
                current.soundMuted ? 'bg-[var(--border)]' : 'bg-[var(--accent)]'
              }`}
            >
              <span
                className={`size-5 rounded-full bg-white transition ${
                  current.soundMuted ? '' : 'translate-x-5 rtl:-translate-x-5'
                }`}
              />
            </span>
          </button>
          <p className="text-xs text-[var(--muted)]">{dict.settings.soundsNote}</p>
        </div>
      </Card>

      <div className="flex justify-center">
        <Button variant="ghost" onClick={logout} loading={busy}>
          {dict.settings.logout}
        </Button>
      </div>
    </div>
  )
}

function Choice({
  label,
  chosen,
  onChoose,
}: {
  label: string
  chosen: boolean
  onChoose: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={chosen}
      onClick={onChoose}
      className={`rounded-[var(--radius-cute)] px-4 py-3 text-start transition active:scale-[0.99] ${
        chosen ? 'bg-[var(--accent-soft)] ring-2 ring-[var(--accent)]' : 'bg-[var(--bg)]'
      }`}
    >
      {label}
    </button>
  )
}
