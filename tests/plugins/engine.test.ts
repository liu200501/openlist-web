import { beforeEach, describe, expect, it, vi } from 'vitest'

const get = vi.fn()
vi.mock('~/api/http', () => ({ get: (...a: unknown[]) => get(...a), post: vi.fn(), request: vi.fn() }))

// jsdom has no Worker; stub the constructor so importing the engine is safe in tests.
const workerCtor = vi.fn(function (this: { postMessage: ReturnType<typeof vi.fn>; terminate: ReturnType<typeof vi.fn>; onmessage: unknown }) {
  this.postMessage = vi.fn()
  this.terminate = vi.fn()
  this.onmessage = null
})
vi.stubGlobal('Worker', workerCtor)

import { enabled, setEnabled } from '~/plugins/engine'

beforeEach(() => {
  localStorage.clear()
  get.mockReset()
  get.mockResolvedValue({ code: 200, message: 'success', data: [] })
})

describe('plugin engine', () => {
  it('is disabled by default', () => {
    expect(enabled()).toBe(false)
  })

  it('persists the enable flag', () => {
    setEnabled(true)
    expect(localStorage.getItem('olw.plugins_enabled')).toBe('1')
    setEnabled(false)
    expect(localStorage.getItem('olw.plugins_enabled')).toBe('0')
  })

  it('does not create a worker when no plugins are published', async () => {
    workerCtor.mockClear()
    setEnabled(true)
    await Promise.resolve()
    await Promise.resolve()
    expect(get).toHaveBeenCalledWith('/public/plugins', undefined)
    expect(workerCtor).not.toHaveBeenCalled()
  })
})
