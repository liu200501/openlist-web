import { beforeEach, describe, expect, it, vi } from 'vitest'

const post = vi.fn()
vi.mock('~/api/http', () => ({ post: (...a: unknown[]) => post(...a), request: vi.fn(), get: vi.fn() }))

import { archiveList, archiveMeta } from '~/api/archive'

beforeEach(() => {
  post.mockReset()
  post.mockResolvedValue({ code: 200, message: 'success', data: { content: [], sign: '', raw_url: '', comment: '', encrypted: false } })
})

describe('archive api', () => {
  it('asks for the tree via meta with an empty archive password', async () => {
    const ac = new AbortController()
    await archiveMeta('/影视/sets.zip', 'folderPwd', '', ac.signal)
    expect(post).toHaveBeenCalledWith('/fs/archive/meta', {
      path: '/影视/sets.zip', password: 'folderPwd', archive_pass: '', refresh: false,
    }, { signal: ac.signal })
  })

  it('lists an inner folder', async () => {
    await archiveList('/a.zip', '/剧集/S01')
    expect(post).toHaveBeenCalledWith('/fs/archive/list', {
      path: '/a.zip', password: '', archive_pass: '', inner_path: '/剧集/S01', page: 1, per_page: 0, refresh: false,
    }, { signal: undefined })
  })
})
