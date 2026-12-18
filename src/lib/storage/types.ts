/**
 * Where bytes live.
 *
 * One interface, two implementations: local disk in development and tests,
 * Liara object storage in production. Nothing above this layer knows or cares
 * which one is in use — that is the whole point, because object storage is not
 * bought until the day before launch.
 */
export interface Storage {
  put(key: string, bytes: Buffer, contentType: string): Promise<void>
  get(key: string): Promise<Buffer | null>
  delete(key: string): Promise<void>
}
