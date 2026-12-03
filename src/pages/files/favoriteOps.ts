import type { Obj } from '~/api/types'
import { t } from '~/i18n'
import * as fav from '~/state/favorite'
const FAVORITE_MOUNT = fav.FAVORITE_MOUNT
import { toast } from '~/ui/Toast'
import { openMenu, type MenuItem } from '~/ui/Menu'
import type { ActionCtx } from './actions'

/** A flat menu of every favorite folder (root first). Selecting one toggles the current item in it. */
export async function favoriteMenu(c: ActionCtx, anchor?: { x: number; y: number }): Promise<void> {
  const o = c.selection[0]
  if (!o) return
  await fav.ensureFavorites()
  const src = fav.sourcePath(c.dir, o.name)
  if (!src) {
    toast.error(t('act.favorite_failed'))
    return
  }
  const name = o.name
  const make = (mountPath: string, label: string): MenuItem => ({
    id: mountPath,
    label,
    checked: fav.isInFolder(mountPath, src),
    disabled: !!fav.busy()[src],
    onSelect: () => void toggle(src, name, mountPath, label),
  })
  const items: MenuItem[] = [
    make(FAVORITE_MOUNT, t('act.favorite_root')),
    ...fav.folders().map((f) => make(f.mount_path, f.name)),
  ]
  const at = anchor ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 }
  openMenu(at, items)
}

async function toggle(src: string, name: string, mountPath: string, label: string): Promise<void> {
  const already = fav.isInFolder(mountPath, src)
  const ok = already ? await fav.remove(src, mountPath) : await fav.add(src, name, mountPath)
  toast[ok ? 'success' : 'error'](
    ok ? t(already ? 'act.favorite_removed' : 'act.favorite_added', { name: label }) : t('act.favorite_failed'),
  )
}
