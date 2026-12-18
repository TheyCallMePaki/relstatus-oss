import { mkdir, readFile, writeFile, rm } from 'node:fs/promises'
import { dirname, resolve, sep } from 'node:path'
import type { Storage } from './types'

/**
 * Development and test storage.
 *
 * The app container's disk is wiped on every redeploy, so this is never the
 * production implementation — it exists so the photo pipeline can be built and
 * tested without buying object storage first.
 */
export class LocalDiskStorage implements Storage {
  constructor(private readonly root: string) {}

  /**
   * Keys come from our own code today, but a path that climbs out of the root
   * is the kind of thing that only ever gets noticed after it's exploited.
   */
  private path(key: string): string {
    const root = resolve(this.root)
    const full = resolve(root, key)
    if (full !== root && !full.startsWith(root + sep)) {
      throw new Error(`storage key escapes the root: ${key}`)
    }
    return full
  }

  /**
   * `contentType` is part of the interface because object storage records it
   * on the object and serves it back as a header. A filesystem has nowhere to
   * put it, so here it is accepted and ignored.
   */
  async put(key: string, bytes: Buffer, _contentType?: string): Promise<void> {
    const p = this.path(key)
    await mkdir(dirname(p), { recursive: true })
    await writeFile(p, bytes)
  }

  async get(key: string): Promise<Buffer | null> {
    const p = this.path(key)
    try {
      return await readFile(p)
    } catch {
      return null
    }
  }

  async delete(key: string): Promise<void> {
    await rm(this.path(key), { force: true })
  }
}
