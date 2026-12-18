import { LocalDiskStorage } from './local-disk'
import type { Storage } from './types'

export type { Storage }

let cached: Storage | null = null

/**
 * Liara object storage slots in here when Phase 3 photos ship — one branch and
 * one new file. Nothing that calls getStorage() changes.
 */
export function getStorage(): Storage {
  if (!cached) cached = new LocalDiskStorage(process.env.STORAGE_ROOT ?? '.storage')
  return cached
}
