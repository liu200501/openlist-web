import { beforeEach, describe, expect, it, vi } from 'vitest'

const get = vi.fn()
const post = vi.fn()
vi.mock('~/api/http', () => ({ get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a), request: vi.fn() }))

import { favoriteAdd, favoriteFolders, favoriteList, favoriteRemove, FAVORITE_MOUNT } from '~/api/favorite'

beforeEach(() => {
  get.mockReset()
  post.mockReset()
  get.mockResolvedValue({ code: 200, message: 'success', data: [] })
  post.mockResolvedValue({ code: 200, message: 'success', data: null })
})

describe('favorite api', () => {
  it('adds to the root mount by default', async () => {
    await favoriteAdd('/影视/a.mkv', 'a.mkv')
    expect(post).toHaveBeenCalledWith('/admin/storage/collect', { path: '/影视/a.mkv', name: 'a.mkv', mount_path: FAVORITE_MOUNT })
  })

  it('adds to a named subfolder', async () => {
    await favoriteAdd('/a', 'a', '/收藏/电影')
    expect(post).toHaveBeenCalledWith('/admin/storage/collect', { path: '/a', name: 'a', mount_path: '/收藏/电影' })
  })

  it('lists root and subfolders', async () => {
    await favoriteList()
    expect(get).toHaveBeenCalledWith('/admin/storage/collect/list', undefined)
    await favoriteList('/收藏/电影')
    expect(get).toHaveBeenCalledWith('/admin/storage/collect/list', { query: { mount_path: '/收藏/电影' } })
    await favoriteFolders()
    expect(get).toHaveBeenCalledWith('/admin/storage/collect/folders', undefined)
  })

  it('removes with and without a mount', async () => {
    await favoriteRemove('/a')
    expect(post).toHaveBeenCalledWith('/admin/storage/collect/remove', { path: '/a', mount_path: undefined })
    await favoriteRemove('/a', '/收藏/电影')
    expect(post).toHaveBeenCalledWith('/admin/storage/collect/remove', { path: '/a', mount_path: '/收藏/电影' })
  })
})
