import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  boolean,
  pgEnum,
  index,
  date,
} from 'drizzle-orm/pg-core'

export const genderEnum = pgEnum('gender', ['female', 'male'])
export const localeEnum = pgEnum('locale', ['fa', 'en'])
export const themeEnum = pgEnum('theme', ['auto', 'light', 'dark'])
export const panelStatusEnum = pgEnum('panel_status', ['active', 'complicated', 'archived'])
export const memberRoleEnum = pgEnum('member_role', ['a', 'b'])
export const subSourceEnum = pgEnum('sub_source', ['paid', 'token'])
export const paymentStatusEnum = pgEnum('payment_status', [
  'pending',
  'paid',
  'failed',
  'cancelled',
  'rejected',
])
export const paymentMethodEnum = pgEnum('payment_method', [
  'card_to_card',
  'bank_gateway',
  'zarinpal',
])
export const tokenSourceEnum = pgEnum('token_source', ['prize_bucket', 'prize_bouquet'])
export const eventKindEnum = pgEnum('event_kind', ['plan', 'anniversary'])
export const notificationKindEnum = pgEnum('notification_kind', [
  'event_soon',
  'partner_wrote',
  'subscription_expiring',
])

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  phone: text('phone').notNull().unique(),
  nickname: text('nickname'),
  gender: genderEnum('gender'),
  locale: localeEnum('locale').notNull().default('fa'),
  theme: themeEnum('theme').notNull().default('auto'),
  /**
   * UI sounds off. Stored on the account rather than in a cookie, because it
   * has to be honoured on a new phone too — a sound you switched off should
   * stay off wherever you sign in.
   */
  soundMuted: boolean('sound_muted').notNull().default(false),
  // A date, not a timestamp: a birthday has no hour, and giving it one drags
  // timezones into something that should never have had them.
  birthDate: date('birth_date'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const sessions = pgTable('sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const otpRequests = pgTable(
  'otp_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    phone: text('phone').notNull(),
    codeHash: text('code_hash').notNull(),
    attempts: integer('attempts').notNull().default(0),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('otp_phone_idx').on(t.phone)],
)

export const panels = pgTable('panels', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name'),
  status: panelStatusEnum('status').notNull().default('active'),
  holdStartedAt: timestamp('hold_started_at', { withTimezone: true }),
  holdEndsAt: timestamp('hold_ends_at', { withTimezone: true }),
  lastHoldAt: timestamp('last_hold_at', { withTimezone: true }),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
  purgedAt: timestamp('purged_at', { withTimezone: true }),
  /**
   * When they started dating — a moment, not a date, because the panel screen
   * ticks it live down to the second. Null until someone sets it; the timer
   * simply does not render until then.
   */
  startedDatingAt: timestamp('started_dating_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const panelMembers = pgTable(
  'panel_members',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    panelId: uuid('panel_id').notNull().references(() => panels.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    role: memberRoleEnum('role').notNull(),
    gender: genderEnum('gender').notNull(),
    holdRequestedAt: timestamp('hold_requested_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('member_user_idx').on(t.userId)],
)

export const invites = pgTable('invites', {
  id: uuid('id').primaryKey().defaultRandom(),
  panelId: uuid('panel_id').notNull().references(() => panels.id, { onDelete: 'cascade' }),
  token: text('token').notNull().unique(),
  createdBy: uuid('created_by').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const subscriptions = pgTable(
  'subscriptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    months: integer('months').notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    source: subSourceEnum('source').notNull(),
    paymentId: uuid('payment_id'),
    tokenId: uuid('token_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('sub_user_idx').on(t.userId)],
)

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    plan: text('plan').notNull(),
    amountToman: integer('amount_toman').notNull(),
    method: paymentMethodEnum('method').notNull(),
    authority: text('authority'),
    refId: text('ref_id'),
    status: paymentStatusEnum('status').notNull().default('pending'),

    /**
     * How someone proves they transferred the money. Two shapes are reserved
     * because the mechanism is Iliya's to decide in the final phase — a typed
     * reference number, an uploaded screenshot, or both. Unique when present,
     * so one screenshot cannot buy the whole city a subscription.
     */
    proofReference: text('proof_reference').unique(),
    proofPhotoId: uuid('proof_photo_id'),

    reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    rejectionReason: text('rejection_reason'),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('payment_status_idx').on(t.status)],
)

export const prizeTokens = pgTable('prize_tokens', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: text('code').notNull().unique(),
  months: integer('months').notNull(),
  source: tokenSourceEnum('source').notNull(),
  issuedToUserId: uuid('issued_to_user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  issuedAt: timestamp('issued_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  redeemedAt: timestamp('redeemed_at', { withTimezone: true }),
  redeemedByUserId: uuid('redeemed_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
})

/**
 * Every image on the site, whatever it is for — journal photos, prize-mission
 * proof, card-to-card payment proof. One table because there is one pipeline.
 *
 * The rows hold keys, never bytes. The bytes live behind `getStorage()`.
 */
export const photos = pgTable('photos', {
  id: uuid('id').primaryKey().defaultRandom(),
  uploaderUserId: uuid('uploader_user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  fullKey: text('full_key').notNull(),
  thumbKey: text('thumb_key').notNull(),
  bytes: integer('bytes').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

/**
 * One row per person, and every part nullable.
 *
 * A half-finished avatar is valid — someone who picks a hair shape and closes
 * the tab should find it there next time. That is why each column saves on its
 * own and there is no "complete" flag to be wrong about.
 */
export const avatars = pgTable('avatars', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  hairShape: text('hair_shape'),
  hairColour: text('hair_colour'),
  outfit: text('outfit'),
  accessory: text('accessory'),
  headwear: text('headwear'),
  facialHair: text('facial_hair'),
  background: text('background'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

/**
 * Her periods. One shared record per panel, rendered differently for each of
 * them — she logs, he reads. That is a UI difference on top of one row, not two
 * tables, because the whole point is that they are looking at the same thing.
 *
 * `date`, not a timestamp: a period starts on a day, not at an instant. Which
 * day an instant falls on is a Tehran-time question, and answering it once at
 * the boundary is cheaper than answering it on every read.
 *
 * Gregorian in the column, Jalali on the screen — same rule as `events`.
 */
export const cyclePeriods = pgTable(
  'cycle_periods',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    panelId: uuid('panel_id')
      .notNull()
      .references(() => panels.id, { onDelete: 'cascade' }),
    startedOn: date('started_on').notNull(),
    /** Null while it is still going. */
    endedOn: date('ended_on'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('cycle_panel_idx').on(t.panelId, t.startedOn)],
)

/**
 * The thread on a period: her notes, his replies.
 *
 * One thread per period, so no parent column — who wrote a line is what makes
 * it a note or a reply, and the order they were written in is the conversation.
 *
 * Deleting follows the journal: the row stays, the body goes, and the timeline
 * shows that something was removed. Her partner seeing a marker is kinder than
 * her partner finding a silent hole. Your own words only, on both sides.
 */
export const cycleNotes = pgTable(
  'cycle_notes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    periodId: uuid('period_id')
      .notNull()
      .references(() => cyclePeriods.id, { onDelete: 'cascade' }),
    panelId: uuid('panel_id')
      .notNull()
      .references(() => panels.id, { onDelete: 'cascade' }),
    authorUserId: uuid('author_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    body: text('body'),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('cycle_note_period_idx').on(t.periodId, t.createdAt)],
)

/**
 * What someone has not read yet.
 *
 * `payload` holds the variable part only — a name, a title, a number. The
 * sentence itself is rendered from i18n at display time, because someone may
 * switch language between being notified and reading it.
 */
export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    panelId: uuid('panel_id').references(() => panels.id, { onDelete: 'cascade' }),
    kind: notificationKindEnum('kind').notNull(),
    payload: text('payload'),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('notification_user_idx').on(t.userId, t.readAt)],
)

/**
 * Shared plans. Either partner may delete any of them — deliberately unlike
 * the journal, because an entry is someone's words and an event is a plan you
 * both have. If the dinner is cancelled, whoever hears first should be able to
 * take it off.
 *
 * `at` is a UTC instant. Jalali is a rendering concern; storing Jalali parts
 * would make every range query a nightmare.
 */
export const events = pgTable(
  'events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    panelId: uuid('panel_id')
      .notNull()
      .references(() => panels.id, { onDelete: 'cascade' }),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    at: timestamp('at', { withTimezone: true }).notNull(),
    kind: eventKindEnum('kind').notNull().default('plan'),
    /** Null means no reminder. Otherwise how long before `at` to warn them. */
    remindMinutesBefore: integer('remind_minutes_before'),
    /** Stamped when the reminder goes out, so a cron that runs twice sends once. */
    remindedAt: timestamp('reminded_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('event_panel_at_idx').on(t.panelId, t.at)],
)

/**
 * The shared journal. One per panel, both partners writing into it — there is
 * no private per-user journal anywhere in this product.
 *
 * Deleting your own text does not remove the row. The words go; the fact that
 * something was here stays, greyed out, so your partner sees you took
 * something back instead of finding a silent hole in the timeline. Only the
 * author can delete, so there is no "who deleted it" worth recording.
 */
export const journalEntries = pgTable(
  'journal_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    panelId: uuid('panel_id')
      .notNull()
      .references(() => panels.id, { onDelete: 'cascade' }),
    authorUserId: uuid('author_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    body: text('body'),
    photoId: uuid('photo_id').references(() => photos.id, { onDelete: 'set null' }),
    editedAt: timestamp('edited_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  // Every read is "this panel, newest first, a page at a time". That is the
  // only access pattern there will ever be.
  (t) => [index('journal_panel_created_idx').on(t.panelId, t.createdAt)],
)
