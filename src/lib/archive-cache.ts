/**
 * LRU cache of decoded image URLs for the archive viewer.
 *
 * The backend's `/ae` endpoint extracts one image from the archive on every request. Without a cache, paging back and
 * forth re-fetches (and re-decompresses) the same image every time. We keep a bounded set of object URLs and prefetch
 * neighbours while the browser is idle, so a flip is instant without downloading the whole archive into the browser.
 */

export interface ArchiveCacheOptions {
  /** Maximum number of cached images. */
  maxEntries?: number
  /** Soft cap on total cached bytes; entries are evicted oldest-first when exceeded. */
  maxBytes?: number
}

interface Entry {
  url: string
  bytes: number
}

const DEFAULT_MAX_ENTRIES = 40
const DEFAULT_MAX_BYTES = 80 * 1024 * 1024

/** Small LRU with both a count and a byte budget. Keys are archive-internal image paths. */
export class ImageUrlCache {
  private map = new Map<string, Entry>()
  private bytes = 0
  private maxEntries: number
  private maxBytes: number

  constructor(o: ArchiveCacheOptions = {}) {
    this.maxEntries = o.maxEntries ?? DEFAULT_MAX_ENTRIES
    this.maxBytes = o.maxBytes ?? DEFAULT_MAX_BYTES
  }

  get(key: string): string | undefined {
    const e = this.map.get(key)
    if (!e) return undefined
    // Refresh recency.
    this.map.delete(key)
    this.map.set(key, e)
    return e.url
  }

  has(key: string): boolean {
    return this.map.has(key)
  }

  set(key: string, url: string, bytes = 0): void {
    const old = this.map.get(key)
    if (old) {
      this.bytes -= old.bytes
      this.map.delete(key)
    }
    this.map.set(key, { url, bytes })
    this.bytes += bytes
    this.evict()
  }

  private evict(): void {
    while (this.map.size > this.maxEntries || (this.bytes > this.maxBytes && this.map.size > 1)) {
      const oldest = this.map.keys().next()
      if (oldest.done) break
      const e = this.map.get(oldest.value)!
      this.revoke(e.url)
      this.bytes -= e.bytes
      this.map.delete(oldest.value)
    }
  }

  /** Revokes every object URL; call when leaving an archive so the browser can free the memory. */
  clear(): void {
    for (const e of this.map.values()) this.revoke(e.url)
    this.map.clear()
    this.bytes = 0
  }

  get size(): number {
    return this.map.size
  }

  private revoke(url: string): void {
    if (url.startsWith('blob:') && typeof URL !== 'undefined') URL.revokeObjectURL(url)
  }
}

/** Runs `fn` on the next idle frame (or a timeout fallback), so prefetching never blocks the visible image. */
export function whenIdle(fn: () => void, timeout = 400): () => void {
  const w = window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void }
  if (typeof w.requestIdleCallback === 'function') {
    const id = w.requestIdleCallback(fn, { timeout })
    return () => w.cancelIdleCallback?.(id)
  }
  const id = window.setTimeout(fn, 16)
  return () => window.clearTimeout(id)
}

/**
 * Decodes bytes off the main thread when supported, then returns an object URL the browser can paint without decoding
 * again. Falls back to a plain blob URL where createImageBitmap is unavailable.
 */
export async function decodeToUrl(bytes: Uint8Array, mime = 'image/jpeg'): Promise<{ url: string; bytes: number }> {
  const blob = new Blob([bytes as BlobPart], { type: mime })
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob)
      bitmap.close()
    } catch {
      // A corrupt or unsupported image still gets a URL; the <img> will show its own error state.
    }
  }
  const url = URL.createObjectURL(blob)
  return { url, bytes: bytes.byteLength }
}
