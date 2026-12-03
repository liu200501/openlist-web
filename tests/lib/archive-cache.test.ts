import { describe, expect, it, vi } from 'vitest'
import { ImageUrlCache } from '~/lib/archive-cache'

describe('ImageUrlCache', () => {
  it('evicts the least-recently-used entry past the count cap', () => {
    const c = new ImageUrlCache({ maxEntries: 2, maxBytes: 1024 * 1024 })
    c.set('a', 'blob:a')
    c.set('b', 'blob:b')
    c.get('a') // a becomes most recent
    c.set('c', 'blob:c')
    expect(c.has('a')).toBe(true)
    expect(c.has('b')).toBe(false)
    expect(c.has('c')).toBe(true)
  })

  it('evicts oldest-first past the byte budget', () => {
    const c = new ImageUrlCache({ maxEntries: 10, maxBytes: 100 })
    c.set('a', 'blob:a', 60)
    c.set('b', 'blob:b', 60)
    expect(c.has('a')).toBe(false)
    expect(c.has('b')).toBe(true)
  })

  it('clear empties the cache', () => {
    const c = new ImageUrlCache()
    c.set('a', 'data:a', 1)
    c.clear()
    expect(c.size).toBe(0)
  })
})
