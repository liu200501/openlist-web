import { batch, createSignal } from 'solid-js'
import {
  favoriteAdd,
  favoriteFolders,
  favoriteList,
  favoriteRemove,
  FAVORITE_MOUNT,
  type FavoriteEntry,
  type FavoriteFolder,
} from '~/api/favorite'
import { onAccountReset } from './session'

export { FAVORITE_MOUNT }
/** The backend writes this marker into the alias storage so a single favorite is not mistaken for the root. */
export const FAVORITE_ROOT_PLACEHOLDER = '__favorite_root__'

export const isFavoritePlaceholder = (name: string): boolean => name === FAVORITE_ROOT_PLACEHOLDER

export const inFavoriteMount = (dir: string): boolean => {
  const mount = FAVORITE_MOUNT.replace(/\/$/, '')
  return dir === mount || dir.startsWith(mount + '/')
}

const [entries, setEntries] = createSignal<FavoriteEntry[]>([])
const [folders, setFolders] = createSignal<FavoriteFolder[]>([])
const [folderPaths, setFolderPaths] = createSignal<Record<string, string[]>>({})
/** Which source paths are pending (an add/remove is in flight): the menu can show a busy state without a refetch. */
const [busy, setBusy] = createSignal<Record<string, boolean>>({})
export { entries, folders, busy }

/**
 * Nothing here loads at boot: the first `ensure()` comes from opening a 收藏 menu. A 5 s throttle keeps repeated
 * openings of that menu from firing a request each time; a write always forces the next `ensure()` to refresh.
 */
const THROTTLE_MS = 5000
let lastList = 0
let nextAllowed = 0
let inflight: Promise<void> | null = null

export function ensureFavorites(force = false): Promise<void> {
  if (!force && Date.now() < nextAllowed) return inflight ?? Promise.resolve()
  if (inflight) return inflight
  lastList = Date.now()
  nextAllowed = lastList + THROTTLE_MS
  inflight = (async () => {
    const r = await favoriteList()
    if (r.code === 200 && Array.isArray(r.data)) {
      setEntries(r.data)
      setFolderPaths((prev) => ({ ...prev, [FAVORITE_MOUNT]: r.data.map((e) => e.path) }))
    }
    const f = await favoriteFolders()
    if (f.code === 200 && Array.isArray(f.data)) {
      setFolders(f.data)
      // Only the subfolders' membership is fetched here (normally few); a failure of one leaves the others intact.
      await Promise.all(
        f.data.map(async (folder) => {
          const sub = await favoriteList(folder.mount_path)
          if (sub.code === 200 && Array.isArray(sub.data)) {
            setFolderPaths((prev) => ({ ...prev, [folder.mount_path]: sub.data.map((e) => e.path) }))
          }
        }),
      )
    }
  })().finally(() => {
    inflight = null
  })
  return inflight
}

/** Lazily fetch just one subfolder's membership when its submenu opens. */
export async function ensureFolder(mountPath: string): Promise<void> {
  if (folderPaths()[mountPath] !== undefined) return
  const r = await favoriteList(mountPath)
  if (r.code === 200 && Array.isArray(r.data)) {
    setFolderPaths((prev) => ({ ...prev, [mountPath]: r.data.map((e) => e.path) }))
  }
}

export const isFavorite = (path: string): boolean => entries().some((e) => e.path === path)
export const isInFolder = (mountPath: string, path: string): boolean =>
  (folderPaths()[mountPath] ?? []).includes(path)

export function displayName(dir: string, name: string): string {
  if (!inFavoriteMount(dir)) return name
  return entries().find((e) => e.path === name || e.name === name)?.name ?? name
}

/** Resolves the source path of an item shown under `/收藏`: there `obj.name` is the display name, not the source path. */
export function sourcePath(dir: string, name: string): string {
  if (!inFavoriteMount(dir)) return (dir.replace(/\/$/, '') || '') + '/' + name
  return entries().find((e) => e.name === name || e.path === name)?.path ?? ''
}

export async function add(path: string, name: string, mountPath = FAVORITE_MOUNT): Promise<boolean> {
  setBusy((prev) => ({ ...prev, [path]: true }))
  try {
    const r = await favoriteAdd(path, name || path.split('/').pop() || path, mountPath)
    if (r.code === 200) {
      batch(() => {
        setEntries((prev) => (prev.some((e) => e.path === path) ? prev : [...prev, { path, name: name || path, line: `${name}:${path}` }]))
        setFolderPaths((prev) => ({ ...prev, [mountPath]: [...(prev[mountPath] ?? []), path] }))
        nextAllowed = 0 // the next menu opening must show the fresh state
      })
      return true
    }
    return false
  } finally {
    setBusy((prev) => ({ ...prev, [path]: false }))
  }
}

export async function remove(path: string, mountPath = FAVORITE_MOUNT): Promise<boolean> {
  setBusy((prev) => ({ ...prev, [path]: true }))
  try {
    const r = await favoriteRemove(path, mountPath)
    if (r.code === 200) {
      batch(() => {
        setEntries((prev) => prev.filter((e) => e.path !== path))
        setFolderPaths((prev) => {
          const cur = prev[mountPath] ?? []
          return { ...prev, [mountPath]: cur.filter((p) => p !== path) }
        })
        nextAllowed = 0
      })
      return true
    }
    return false
  } finally {
    setBusy((prev) => ({ ...prev, [path]: false }))
  }
}

onAccountReset(() => {
  batch(() => {
    setEntries([])
    setFolders([])
    setFolderPaths({})
    setBusy({})
  })
  lastList = 0
  nextAllowed = 0
  inflight = null
})
