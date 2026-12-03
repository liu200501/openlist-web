/**
 * HEIC/HEIF decoding via libheif-js, loaded only when such an image is opened. Keeps the library out of the initial
 * bundle; the browser handles every format it can decode natively, so this path is only a fallback for HEIC/HEIF/AVIF.
 */

const HEIF_EXT = /^.(heic|heif|hif|avif)$/i

// libheif-js is declared in env.d.ts; its runtime shape is checked defensively below.
type HeifModule = typeof import('libheif-js')
let libPromise: Promise<HeifModule> | null = null

export function isHeif(name: string): boolean {
  const i = name.lastIndexOf('.')
  return i >= 0 && HEIF_EXT.test(name.slice(i))
}

function ext(name: string): string {
  const i = name.lastIndexOf('.')
  return i >= 0 ? name.slice(i + 1).toLowerCase() : ''
}

/** Fetch the bytes and decode through libheif into a PNG data URL; returns null on any failure. */
export async function decodeHeic(url: string, name: string, signal?: AbortSignal): Promise<string | null> {
  try {
    const res = await fetch(url, { signal })
    if (!res.ok) return null
    const buf = await res.arrayBuffer()
    if (signal?.aborted) return null
    libPromise ??= import('libheif-js')
    const mod = await libPromise as unknown as Record<string, unknown>
    const inner = (mod.default ?? mod) as Record<string, unknown>
    const instantiate = inner.instantiate as (() => Promise<unknown>) | undefined
    if (typeof instantiate !== 'function') return null
    const heif = await instantiate() as Record<string, unknown>
    // Different libheif-js builds expose different entry points; probe the common ones.
    const decode = (heif.decode_buffer ?? heif.decodeBuffer ?? (heif as { HeifDecoder?: Record<string, unknown> }).HeifDecoder?.decode_buffer) as
      | ((b: ArrayBuffer, e: string) => { image?: { display?: (w: number, h: number) => string } })
      | undefined
    if (typeof decode !== 'function') return null
    const out = decode(buf, ext(name))
    const data = out?.image?.display?.(0, 0)
    return typeof data === 'string' && data.startsWith('data:') ? data : null
  } catch {
    return null
  }
}
