import { describe, expect, it } from 'vitest'
import { hasMath, hasMermaid } from '~/lib/markdown-extras'

describe('markdown extras detection', () => {
  it('detects mermaid fences only', () => {
    expect(hasMermaid('```mermaid\ngraph TD;A-->B\n```')).toBe(true)
    expect(hasMermaid('```js\ncode\n```')).toBe(false)
    expect(hasMermaid('plain text')).toBe(false)
  })

  it('detects math without false positives on currency', () => {
    expect(hasMath('E = $mc^2$')).toBe(true)
    expect(hasMath('$$\\frac{a}{b}$$')).toBe(true)
    expect(hasMath('\\(x^2\\)')).toBe(true)
    expect(hasMath('I paid 5$ and 6$')).toBe(false)
  })
})
