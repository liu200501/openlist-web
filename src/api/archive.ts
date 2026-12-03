import { post, type Resp } from './http'
import type { Obj } from './types'

/** A node of the archive's tree: `children` is null until /fs/archive/list is asked for that folder. */
export interface ArchiveNode extends Obj {
  children: ArchiveNode[] | null
}

export interface ArchiveMeta {
  content: ArchiveNode[] | null
  raw_url: string
  sign: string
  comment: string
  encrypted: boolean
  sort?: { order_by: string; order_direction: string; extract_folder: string }
}

export const archiveMeta = (path: string, password = '', archivePass = '', signal?: AbortSignal): Promise<Resp<ArchiveMeta>> =>
  post('/fs/archive/meta', { path, password, archive_pass: archivePass, refresh: false }, { signal })

export const archiveList = (path: string, innerPath = '/', password = '', archivePass = '', signal?: AbortSignal): Promise<Resp<{ content: ArchiveNode[] | null; total: number }>> =>
  post('/fs/archive/list', { path, password, archive_pass: archivePass, inner_path: innerPath, page: 1, per_page: 0, refresh: false }, { signal })
