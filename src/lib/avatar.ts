import { eq } from 'drizzle-orm'
import { avatars } from '@/db/schema'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Db = any

/**
 * The avatar is one flat character varied by shape and colour. No skin colour
 * and no layered hair — that is the spec, and it is what makes the whole thing
 * drawable in-house without an illustrator.
 */
export const HAIR_SHAPES = [
  'short',
  'buzz',
  'bob',
  'long',
  'wavy',
  'curly',
  'afro',
  'bun',
  'updo',
  'ponytail',
  'braid',
  'fringe',
] as const

export const HAIR_COLOURS = [
  'black',
  'brown',
  'chestnut',
  'blonde',
  'red',
  'grey',
  // What people here actually dye: عسلی, بادمجونی, خاکستری, پلاتینی.
  'honey',
  'burgundy',
  'ash',
  'platinum',
] as const

export const OUTFITS = [
  'tee',
  'shirt',
  'hoodie',
  'dress',
  'jacket',
  'sweater',
  'turtleneck',
  // مانتو — the most-worn outfit in the country, and it was missing.
  'manto',
  'suit',
] as const

/** Face and ears. Anything worn on the head is `HEADWEAR`. */
export const ACCESSORIES = [
  'none',
  'glasses',
  'sunglasses',
  'earrings',
  'freckles',
  'blush',
] as const

/**
 * Worn on the head, and its own part rather than an accessory — a روسری is not
 * in the same category as earrings, and plenty of people need one to recognise
 * themselves. It is offered as a choice, never a default.
 */
export const HEADWEAR = ['none', 'scarf', 'cap', 'beanie', 'headband'] as const

export const FACIAL_HAIR = ['none', 'stubble', 'moustache', 'beard', 'goatee'] as const

/** So two avatars side by side on the dashboard do not read as one. */
export const BACKGROUNDS = ['rose', 'sky', 'mint', 'butter', 'lilac', 'sand'] as const

export const AVATAR_PARTS = {
  hairShape: HAIR_SHAPES,
  hairColour: HAIR_COLOURS,
  outfit: OUTFITS,
  accessory: ACCESSORIES,
  headwear: HEADWEAR,
  facialHair: FACIAL_HAIR,
  background: BACKGROUNDS,
} as const

export type AvatarPart = keyof typeof AVATAR_PARTS

export type Avatar = {
  hairShape: string | null
  hairColour: string | null
  outfit: string | null
  accessory: string | null
  headwear: string | null
  facialHair: string | null
  background: string | null
}

export const EMPTY_AVATAR: Avatar = {
  hairShape: null,
  hairColour: null,
  outfit: null,
  accessory: null,
  headwear: null,
  facialHair: null,
  background: null,
}

function isPart(part: string): part is AvatarPart {
  return part in AVATAR_PARTS
}

/**
 * Save one part.
 *
 * The value is checked against its list rather than trusted. These strings end
 * up inside generated SVG, and an open text column here is an injection with
 * extra steps.
 */
export async function saveAvatarPart(
  db: Db,
  { userId, part, value }: { userId: string; part: string; value: string },
): Promise<{ ok: true; avatar: Avatar } | { ok: false; error: 'unknown_part' | 'bad_value' }> {
  if (!isPart(part)) return { ok: false, error: 'unknown_part' }
  if (!(AVATAR_PARTS[part] as readonly string[]).includes(value)) {
    return { ok: false, error: 'bad_value' }
  }

  const [row] = await db
    .insert(avatars)
    .values({ userId, [part]: value })
    .onConflictDoUpdate({
      target: avatars.userId,
      set: { [part]: value, updatedAt: new Date() },
    })
    .returning()

  return { ok: true, avatar: toAvatar(row) }
}

/** All-null rather than a throw: someone who has never opened the picker is not an error. */
export async function getAvatar(db: Db, userId: string): Promise<Avatar> {
  const [row] = await db.select().from(avatars).where(eq(avatars.userId, userId)).limit(1)
  return row ? toAvatar(row) : { ...EMPTY_AVATAR }
}

function toAvatar(row: any): Avatar {
  return {
    hairShape: row.hairShape,
    hairColour: row.hairColour,
    outfit: row.outfit,
    accessory: row.accessory,
    headwear: row.headwear ?? null,
    facialHair: row.facialHair ?? null,
    background: row.background ?? null,
  }
}
