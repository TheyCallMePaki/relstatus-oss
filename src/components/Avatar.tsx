import type { ReactNode } from 'react'
import {
  ACCESSORIES,
  BACKGROUNDS,
  FACIAL_HAIR,
  HAIR_COLOURS,
  HAIR_SHAPES,
  HEADWEAR,
  OUTFITS,
  type Avatar as AvatarParts,
} from '@/lib/avatar'

/**
 * The avatar, drawn.
 *
 * A pure function of the parts — no network, no `<img>`, no external file. Inline
 * SVG so it themes for free and costs nothing to serve: two avatars on a
 * dashboard are a few hundred bytes of markup, not two requests over Iranian
 * mobile data.
 *
 * There is **no skin tone anywhere in here**, on purpose. The face is the same
 * surface colour as the card behind it, outlined in ink, and the character is
 * varied by hair, outfit, headwear, facial hair and accessory alone. Hair is
 * still **one shape at a time** — the highlight is shading on that shape, not a
 * second layer of hair.
 *
 * Anything it does not recognise is dropped rather than drawn. A part list can
 * shrink, or a row can be older than the code reading it, and neither is a
 * reason to show somebody a broken picture.
 */

const INK = 'var(--ink)'
const SURFACE = 'var(--surface)'
const ACCENT = 'var(--accent)'
const ACCENT_DEEP = 'var(--accent-deep)'
const ACCENT_SOFT = 'var(--accent-soft)'

/** Hair is the one place with real pigment. Fixed hex, so it stays hair in both themes. */
export const HAIR_HEX: Record<string, string> = {
  black: '#2a2430',
  brown: '#6b4a35',
  chestnut: '#a05c3a',
  blonde: '#e0b774',
  red: '#c1502e',
  grey: '#b6adb8',
  honey: '#c98f4e',
  burgundy: '#7d2f43',
  ash: '#8c8189',
  platinum: '#ded3d8',
}

/** The six background tints. */
export const BACKGROUND_HEX: Record<string, string> = {
  // `rose`, not `blush`: blush is a pair of pink cheeks, and one word cannot be
  // two options with two different meanings in the same picker.
  rose: '#ffd8e8',
  sky: '#d6e8fb',
  mint: '#d3efe0',
  butter: '#fbeecb',
  lilac: '#e5dcf7',
  sand: '#f0e3d6',
}

const DEFAULT_HAIR = HAIR_HEX.black

function chosen<T extends readonly string[]>(list: T, value: string | null): T[number] | null {
  return value !== null && (list as readonly string[]).includes(value) ? value : null
}

/** A lighter version of a hair colour, for its highlight. */
function lighten(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  const up = (c: number) => Math.min(255, Math.round(c + (255 - c) * 0.35))
  const r = up((n >> 16) & 255)
  const g = up((n >> 8) & 255)
  const b = up(n & 255)
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`
}

/* ── hair ─────────────────────────────────────────────────────────────────── */

const HAIR: Record<string, { d: string; highlight?: string; extra?: ReactNode }> = {
  short: {
    d: 'M31 41 C31 24 40 20 50 20 C60 20 69 24 69 41 C66 31 60 29 50 29 C40 29 34 31 31 41 Z',
    highlight: 'M39 27 C43 24 48 23 53 24',
  },
  buzz: {
    d: 'M33 38 C34 26 41 23 50 23 C59 23 66 26 67 38 C63 33 57 32 50 32 C43 32 37 33 33 38 Z',
  },
  bob: {
    d: 'M29 45 C29 23 39 19 50 19 C61 19 71 23 71 45 L71 54 L63 54 C67 42 62 30 50 30 C38 30 33 42 37 54 L29 54 Z',
    highlight: 'M38 26 C42 22 48 21 53 22',
  },
  long: {
    d: 'M28 46 C28 23 38 18 50 18 C62 18 72 23 72 46 L72 76 L63 76 C67 53 63 29 50 29 C37 29 33 53 37 76 L28 76 Z',
    highlight: 'M37 26 C41 22 47 21 52 22',
  },
  wavy: {
    d: 'M28 46 C28 23 38 18 50 18 C62 18 72 23 72 46 C74 54 70 60 72 68 C68 72 70 76 66 78 C68 54 64 29 50 29 C36 29 32 54 34 78 C30 76 32 72 28 68 C30 60 26 54 28 46 Z',
    highlight: 'M37 26 C41 22 47 21 52 22',
  },
  curly: {
    d: '',
    extra: (
      <>
        <circle cx="36" cy="28" r="8.5" />
        <circle cx="50" cy="22" r="9.5" />
        <circle cx="64" cy="28" r="8.5" />
        <circle cx="31" cy="39" r="6.5" />
        <circle cx="69" cy="39" r="6.5" />
      </>
    ),
  },
  afro: {
    d: '',
    extra: (
      <>
        <circle cx="50" cy="26" r="21" />
        <circle cx="31" cy="36" r="9" />
        <circle cx="69" cy="36" r="9" />
      </>
    ),
  },
  bun: {
    d: 'M31 40 C31 24 40 20 50 20 C60 20 69 24 69 40 C66 30 60 28 50 28 C40 28 34 30 31 40 Z',
    extra: <circle cx="50" cy="15" r="8" />,
    highlight: 'M39 26 C43 23 48 22 53 23',
  },
  updo: {
    d: 'M30 42 C30 23 39 19 50 19 C61 19 70 23 70 42 C67 31 60 28 50 28 C40 28 33 31 30 42 Z',
    extra: (
      <>
        <ellipse cx="50" cy="12" rx="11" ry="7" />
        <circle cx="41" cy="17" r="4" />
        <circle cx="59" cy="17" r="4" />
      </>
    ),
  },
  ponytail: {
    d: 'M30 42 C30 23 39 19 50 19 C61 19 70 23 70 42 C67 31 60 28 50 28 C40 28 33 31 30 42 Z',
    extra: (
      <path d="M68 32 C78 36 80 48 76 60 C74 66 70 68 68 66 C72 56 72 44 66 38 Z" />
    ),
    highlight: 'M39 26 C43 23 48 22 53 23',
  },
  braid: {
    d: 'M30 43 C30 23 39 19 50 19 C61 19 70 23 70 43 C67 31 60 28 50 28 C40 28 33 31 30 43 Z',
    extra: (
      <>
        <path d="M34 40 C30 48 30 58 33 66 L41 66 C38 58 38 48 40 41 Z" />
        <path d="M66 40 C70 48 70 58 67 66 L59 66 C62 58 62 48 60 41 Z" />
        <circle cx="37" cy="70" r="3" />
        <circle cx="63" cy="70" r="3" />
      </>
    ),
  },
  fringe: {
    // Straight across the forehead and down past the ears. Drawn as one solid
    // sweep — the earlier hollow version left a white notch by the right eye.
    d: 'M29 46 C29 23 39 19 50 19 C61 19 71 23 71 46 L71 52 L65 52 L64 34 L36 34 L35 52 L29 52 Z',
    highlight: 'M41 25 C45 22.5 51 22.5 56 24',
  },
}

/* ── outfits ──────────────────────────────────────────────────────────────── */

const SHOULDERS = 'M20 100 C20 78 33 66 50 66 C67 66 80 78 80 100 Z'

const OUTFIT: Record<string, ReactNode> = {
  tee: (
    <>
      <path d={SHOULDERS} fill={ACCENT} />
      <path d="M42 67 C45 72 55 72 58 67" fill="none" stroke={ACCENT_DEEP} strokeWidth="2" />
    </>
  ),
  shirt: (
    <>
      <path d={SHOULDERS} fill={ACCENT} />
      <path d="M43 67 L50 78 L57 67" fill={SURFACE} stroke={ACCENT_DEEP} strokeWidth="2" />
      <path d="M50 80 L50 100" stroke={ACCENT_DEEP} strokeWidth="1.6" />
    </>
  ),
  hoodie: (
    <>
      <path d={SHOULDERS} fill={ACCENT} />
      <path
        d="M33 70 C37 80 44 84 50 84 C56 84 63 80 67 70"
        fill="none"
        stroke={ACCENT_DEEP}
        strokeWidth="2.8"
      />
      <path d="M44 84 L44 96" stroke={ACCENT_DEEP} strokeWidth="2" />
      <path d="M56 84 L56 96" stroke={ACCENT_DEEP} strokeWidth="2" />
    </>
  ),
  dress: (
    <>
      <path d="M16 100 C19 78 33 66 50 66 C67 66 81 78 84 100 Z" fill={ACCENT} />
      <path d="M33 84 C40 88 60 88 67 84" fill="none" stroke={ACCENT_DEEP} strokeWidth="2.2" />
    </>
  ),
  jacket: (
    <>
      <path d={SHOULDERS} fill={ACCENT} />
      <path d="M42 67 L50 79 L58 67" fill={SURFACE} stroke={ACCENT_DEEP} strokeWidth="2" />
      <path d="M50 79 L50 100" stroke={ACCENT_DEEP} strokeWidth="2.4" />
      <path d="M30 74 L30 100" stroke={ACCENT_DEEP} strokeWidth="1.6" />
      <path d="M70 74 L70 100" stroke={ACCENT_DEEP} strokeWidth="1.6" />
    </>
  ),
  sweater: (
    <>
      <path d={SHOULDERS} fill={ACCENT} />
      <path d="M41 68 C45 74 55 74 59 68" fill="none" stroke={ACCENT_DEEP} strokeWidth="2.6" />
      <path d="M26 86 L74 86" stroke={ACCENT_DEEP} strokeWidth="1.4" />
      <path d="M26 92 L74 92" stroke={ACCENT_DEEP} strokeWidth="1.4" />
    </>
  ),
  turtleneck: (
    <>
      <path d={SHOULDERS} fill={ACCENT} />
      <path
        d="M41 62 C44 60 56 60 59 62 L59 70 C56 72 44 72 41 70 Z"
        fill={ACCENT}
        stroke={ACCENT_DEEP}
        strokeWidth="1.8"
      />
    </>
  ),
  manto: (
    <>
      {/* مانتو — long, open at the front, buttoned. The most-worn outfit here. */}
      <path d="M18 100 C19 76 32 65 50 65 C68 65 81 76 82 100 Z" fill={ACCENT} />
      <path d="M50 65 L50 100" stroke={ACCENT_DEEP} strokeWidth="2" />
      <circle cx="50" cy="76" r="1.6" fill={ACCENT_DEEP} />
      <circle cx="50" cy="86" r="1.6" fill={ACCENT_DEEP} />
      <circle cx="50" cy="96" r="1.6" fill={ACCENT_DEEP} />
    </>
  ),
  suit: (
    <>
      <path d={SHOULDERS} fill={ACCENT_DEEP} />
      {/* Shirt, then a narrow tie — a wide one reads as a bib. */}
      <path d="M43 67 L50 82 L57 67" fill={SURFACE} />
      <path d="M48 70 L50 69 L52 70 L51.5 84 L48.5 84 Z" fill={ACCENT} />
      <path d="M43 67 L50 82 L57 67" fill="none" stroke={INK} strokeWidth="1.4" />
    </>
  ),
}

/* ── the rest ─────────────────────────────────────────────────────────────── */

const FACIAL: Record<string, ReactNode> = {
  stubble: (
    <path
      d="M34 45 C34 58 41 62 50 62 C59 62 66 58 66 45 C64 55 58 58 50 58 C42 58 36 55 34 45 Z"
      opacity="0.35"
    />
  ),
  moustache: <path d="M43 52 C46 50 48 51 50 52 C52 51 54 50 57 52 C54 55 46 55 43 52 Z" />,
  beard: (
    <path d="M33 44 C33 59 41 64 50 64 C59 64 67 59 67 44 C65 54 59 57 50 57 C41 57 35 54 33 44 Z" />
  ),
  goatee: (
    <>
      <path d="M44 52 C47 50 53 50 56 52 C53 54 47 54 44 52 Z" />
      <path d="M45 57 C47 56 53 56 55 57 C54 62 46 62 45 57 Z" />
    </>
  ),
}

const HEAD: Record<string, ReactNode> = {
  scarf: (
    // A hole through the middle rather than a second head: fillRule evenodd
    // makes the inner ring transparent, so the face shows through.
    <path
      fillRule="evenodd"
      d="M27 45 C27 21 39 15 50 15 C61 15 73 21 73 45 C73 53 70 59 66 63 L75 82 L25 82 L34 63 C30 59 27 53 27 45 Z
         M50 24 A18 18 0 1 0 50 60 A18 18 0 1 0 50 24 Z"
      fill={ACCENT_DEEP}
    />
  ),
  cap: (
    <g fill={ACCENT_DEEP}>
      <path d="M30 36 C30 21 40 17 50 17 C60 17 70 21 70 36 Z" />
      <path d="M27 36 L73 36 C73 40 67 41.5 58 41.5 L27 40 Z" />
    </g>
  ),
  beanie: (
    <g fill={ACCENT_DEEP}>
      <path d="M30 36 C30 20 40 16 50 16 C60 16 70 20 70 36 Z" />
      <rect x="28" y="35" width="44" height="7" rx="3.5" />
      <circle cx="50" cy="12" r="4" />
    </g>
  ),
  headband: <rect x="30" y="30" width="40" height="6" rx="3" fill={ACCENT_DEEP} />,
}

const ACCESSORY: Record<string, ReactNode> = {
  glasses: (
    <g fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round">
      <circle cx="42" cy="42" r="6.5" />
      <circle cx="58" cy="42" r="6.5" />
      <path d="M48.5 42 L51.5 42" />
      <path d="M35.5 41 L31 40" />
      <path d="M64.5 41 L69 40" />
    </g>
  ),
  sunglasses: (
    <g>
      <path
        d="M35 38 L48 38 L47 46 C44 48 38 48 36 45 Z"
        fill={INK}
      />
      <path d="M52 38 L65 38 L64 45 C62 48 56 48 53 46 Z" fill={INK} />
      <path d="M48 40 L52 40" stroke={INK} strokeWidth="2" />
    </g>
  ),
  earrings: (
    <g fill={ACCENT_DEEP}>
      <circle cx="35" cy="53" r="2.8" />
      <circle cx="65" cy="53" r="2.8" />
    </g>
  ),
  freckles: (
    <g fill={INK} opacity="0.4">
      <circle cx="38" cy="47" r="1" />
      <circle cx="42" cy="49" r="1" />
      <circle cx="35" cy="50" r="1" />
      <circle cx="62" cy="47" r="1" />
      <circle cx="58" cy="49" r="1" />
      <circle cx="65" cy="50" r="1" />
    </g>
  ),
  blush: (
    <g fill={ACCENT} opacity="0.45">
      <ellipse cx="36" cy="48" rx="5" ry="3.2" />
      <ellipse cx="64" cy="48" rx="5" ry="3.2" />
    </g>
  ),
}

export function Avatar({
  avatar,
  size = 96,
  label,
  className,
}: {
  avatar: AvatarParts
  size?: number
  /** Give it a label where it carries meaning; leave it off where it is decoration. */
  label?: string
  className?: string
}) {
  const shape = chosen(HAIR_SHAPES, avatar.hairShape)
  const colour = chosen(HAIR_COLOURS, avatar.hairColour)
  const wearing = chosen(OUTFITS, avatar.outfit)
  const extra = chosen(ACCESSORIES, avatar.accessory)
  const hat = chosen(HEADWEAR, avatar.headwear)
  const beard = chosen(FACIAL_HAIR, avatar.facialHair)
  const bg = chosen(BACKGROUNDS, avatar.background)

  const hairHex = (colour && HAIR_HEX[colour]) || DEFAULT_HAIR
  const hair = shape ? HAIR[shape] : null
  const outfit = wearing ? OUTFIT[wearing] : null
  const accessory = extra && extra !== 'none' ? ACCESSORY[extra] : null
  const headwear = hat && hat !== 'none' ? HEAD[hat] : null
  const facial = beard && beard !== 'none' ? FACIAL[beard] : null

  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={className}
      strokeLinejoin="round"
      strokeLinecap="round"
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' })}
    >
      <circle cx="50" cy="50" r="49" fill={bg ? BACKGROUND_HEX[bg] : ACCENT_SOFT} />

      {/*
        Neck first, so the head covers its top and the shoulders cover its
        bottom — only the span between them shows. Straight sides on purpose: a
        rounded rect here reads as a bow tie.
      */}
      <path d="M44.5 50 L44.5 68 L55.5 68 L55.5 50" fill={SURFACE} stroke={INK} strokeWidth="2.2" />

      {outfit ? (
        <g data-part="outfit" data-value={wearing}>
          {outfit}
        </g>
      ) : (
        <path d={SHOULDERS} fill={SURFACE} stroke={INK} strokeWidth="2.4" />
      )}

      {/*
        Ears, then the head over their inner half. Any bigger or further out and
        the outline closes into a ring, which reads as headphones.
      */}
      <g fill={SURFACE} stroke={INK} strokeWidth="2.2">
        <circle cx="33.5" cy="45" r="3.4" />
        <circle cx="66.5" cy="45" r="3.4" />
      </g>

      <g data-part="face">
        <circle cx="50" cy="42" r="18.5" fill={SURFACE} stroke={INK} strokeWidth="2.4" />

        <g stroke={hairHex} strokeWidth="2" fill="none" opacity="0.9">
          <path d="M39 35 C41 33.5 45 33.5 47 35" />
          <path d="M53 35 C55 33.5 59 33.5 61 35" />
        </g>

        <circle cx="43" cy="41" r="2.6" fill={INK} />
        <circle cx="57" cy="41" r="2.6" fill={INK} />
        {/* Shine in the surface colour, so it reads in both themes. */}
        <circle cx="43.9" cy="40.1" r="0.9" fill={SURFACE} />
        <circle cx="57.9" cy="40.1" r="0.9" fill={SURFACE} />

        {facial ? (
          <g data-part="facialHair" data-value={beard} fill={hairHex}>
            {facial}
          </g>
        ) : null}

        <path d="M44.5 49.5 Q50 54.5 55.5 49.5" fill="none" stroke={INK} strokeWidth="2.2" />
      </g>

      {hair ? (
        <g data-part="hair" data-value={shape}>
          {hair.d ? <path d={hair.d} fill={hairHex} /> : null}
          {hair.extra ? <g fill={hairHex}>{hair.extra}</g> : null}
          {hair.highlight ? (
            <path d={hair.highlight} fill="none" stroke={lighten(hairHex)} strokeWidth="2.4" />
          ) : null}
        </g>
      ) : null}

      {headwear ? (
        <g data-part="headwear" data-value={hat}>
          {headwear}
        </g>
      ) : null}

      {accessory ? (
        <g data-part="accessory" data-value={extra}>
          {accessory}
        </g>
      ) : null}
    </svg>
  )
}
