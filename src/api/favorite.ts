import { get, post, type Resp } from './http'

export interface FavoriteEntry {
  name: string
  path: string
  line: string
}

export interface FavoriteFolder {
  name: string
  mount_path: string
}

/** The backend collects source paths into an alias storage mounted at `/收藏` by default. */
export const FAVORITE_MOUNT = '/收藏'

export const favoriteAdd = (path: string, name?: string, mountPath = FAVORITE_MOUNT): Promise<Resp<null>> =>
  post('/admin/storage/collect', { path, name, mount_path: mountPath })

export const favoriteList = (mountPath?: string): Promise<Resp<FavoriteEntry[]>> =>
  get('/admin/storage/collect/list', mountPath ? { query: { mount_path: mountPath } } : undefined)

export const favoriteRemove = (path: string, mountPath?: string): Promise<Resp<null>> =>
  post('/admin/storage/collect/remove', { path, mount_path: mountPath })

export const favoriteFolders = (): Promise<Resp<FavoriteFolder[]>> =>
  get('/admin/storage/collect/folders', undefined)
