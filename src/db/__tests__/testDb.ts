import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import * as schema from '@/db/schema'

const TABLES = [
  'cycle_notes',
  'cycle_periods',
  'avatars',
  'notifications',
  'events',
  'journal_entries',
  'photos',
  'subscriptions',
  'payments',
  'prize_tokens',
  'sessions',
  'otp_requests',
  'invites',
  'panel_members',
  'panels',
  'users',
]

/**
 * Boots an in-process Postgres and applies every generated migration.
 *
 * Booting PGlite costs seconds, so create this ONCE per test file in
 * `beforeAll` and call `reset()` in `beforeEach` to clear state between
 * tests. Creating it per-test blows Vitest's hook timeout.
 */
export async function createTestDb() {
  const client = new PGlite()
  const dir = join(process.cwd(), 'drizzle')
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
  for (const file of files) {
    const sql = readFileSync(join(dir, file), 'utf8')
    for (const stmt of sql.split('--> statement-breakpoint')) {
      if (stmt.trim()) await client.exec(stmt)
    }
  }

  return {
    db: drizzle(client, { schema }),
    reset: async () => {
      await client.exec(`TRUNCATE ${TABLES.join(', ')} RESTART IDENTITY CASCADE;`)
    },
    close: () => client.close(),
  }
}
