import { createMemo, createSignal, For, onCleanup, onMount, Show } from 'solid-js'
import { archiveList, archiveMeta, type ArchiveNode } from '~/api/archive'
import { appConfig } from '~/config'
import { t } from '~/i18n'
import { ImageUrlCache, whenIdle } from '~/lib/archive-cache'
import { encodePath } from '~/lib/path'
import { Button } from '~/ui/Button'
import { Spinner } from '~/ui/Feedback'
import type { ViewCtx } from './context'
import '~/styles/archive.css'

const IMAGE_EXT = /\.(jpe?g|png|gif|webp|bmp|avif|svg)$/i

/**
 * Browse an archive without downloading it: the backend lists its entries and extracts only the image the user opens,
 * via `/ae<archive>?inner=<path>&sign=<sign>`. Opened images are cached (LRU) and neighbours are prefetched while idle,
 * so flipping through a photo archive is fast and never downloads the whole file into the browser.
 */
export function ArchiveView(props: { ctx: ViewCtx }) {
  const ctx = props.ctx
  const cache = new ImageUrlCache()
  onCleanup(() => cache.clear())

  const [nodes, setNodes] = createSignal<ArchiveNode[]>([])
  const [inner, setInner] = createSignal<string[]>([])
  const [sign, setSign] = createSignal('')
  const [password, setPassword] = createSignal('')
  const [needPassword, setNeedPassword] = createSignal(false)
  const [loading, setLoading] = createSignal(true)
  const [error, setError] = createSignal('')
  const [current, setCurrent] = createSignal<string | null>(null)

  const archivePath = () => ctx.path

  /** The `/ae` link for one image inside the archive. */
  const imageUrl = (name: string): string => {
    const p = '/' + [...inner(), name].map(encodeURIComponent).join('/')
    const base = `${appConfig.apiBase}/ae${encodePath(archivePath())}`
    const q = new URLSearchParams()
    q.set('inner', p)
    if (sign()) q.set('sign', sign())
    if (password()) q.set('pass', password())
    return `${base}?${q.toString()}`
  }

  const load = async (refresh = false) => {
    setLoading(true)
    setError('')
    const m = await archiveMeta(archivePath(), ctx.data.sign ? '' : '', password())
    if (m.code === 202) {
      setNeedPassword(true)
      setLoading(false)
      return
    }
    if (m.code !== 200) {
      setError(m.message || t('viewer.load_failed'))
      setLoading(false)
      return
    }
    setSign(m.data.sign)
    if (m.data.encrypted && !password()) {
      setNeedPassword(true)
      setLoading(false)
      return
    }
    setNeedPassword(false)
    // Prefer the tree returned by meta; only ask for a listing when the backend omitted it.
    if (m.data.content !== null && (!refresh || inner().length === 0)) {
      setNodes(m.data.content)
      setLoading(false)
      return
    }
    const l = await archiveList(archivePath(), '/' + inner().join('/'), '', password())
    if (l.code === 200) setNodes(l.data.content ?? [])
    else setError(l.message || t('viewer.load_failed'))
    setLoading(false)
  }

  onMount(() => {
    void load(true)
  })

  const here = createMemo(() => {
    let list = nodes()
    for (const part of inner()) {
      const next = list.find((n) => n.name === part)
      if (!next) return []
      list = next.children ?? []
    }
    return list
  })
  const dirs = createMemo(() => here().filter((n) => n.is_dir))
  const images = createMemo(() => here().filter((n) => !n.is_dir && IMAGE_EXT.test(n.name)))

  const openImage = (name: string) => {
    setCurrent(name)
    const url = imageUrl(name)
    cache.set(name, url)
    // Prefetch the immediate neighbours only when the browser is idle.
    const imgs = images()
    const i = imgs.findIndex((n) => n.name === name)
    whenIdle(() => {
      for (const j of [i - 1, i + 1]) {
        const n = imgs[j]
        if (n && !cache.has(n.name)) cache.set(n.name, imageUrl(n.name))
      }
    })
  }

  const enterDir = (name: string) => {
    setInner((prev) => [...prev, name])
    setCurrent(null)
    const node = here().find((n) => n.name === name)
    if (!node?.children) void load()
  }
  const goUp = () => {
    setInner((prev) => prev.slice(0, -1))
    setCurrent(null)
    void load()
  }

  return (
    <div class="archive-view">
      <div class="archive-bar">
        <Button variant="ghost" disabled={!inner().length} onClick={goUp}>{t('archive.up')}</Button>
        <span class="archive-crumb">{archivePath()}{inner().length ? ' / ' + inner().join(' / ') : ''}</span>
      </div>
      <Show when={loading()}>
        <div class="vw-wait"><Spinner /></div>
      </Show>
      <Show when={!loading() && error()}>
        <div class="archive-error" role="alert">{error()}</div>
      </Show>
      <Show when={needPassword()}>
        <div class="archive-pass">
          <label>{t('ops.archive_pass')}</label>
          <input type="password" value={password()} onInput={(e) => setPassword(e.currentTarget.value)} />
          <Button variant="primary" onClick={() => void load()}>{t('common.ok')}</Button>
        </div>
      </Show>
      <Show when={!loading() && !needPassword()}>
        <Show when={current()} fallback={
          <div class="archive-grid">
            <For each={dirs()}>{(d) => (
              <button type="button" class="archive-item" onClick={() => enterDir(d.name)}>
                <span class="archive-ico">📁</span><span class="archive-name">{d.name}</span>
              </button>
            )}</For>
            <For each={images()}>{(img) => (
              <button type="button" class="archive-item" onClick={() => openImage(img.name)}>
                <img src={cache.get(img.name) ?? imageUrl(img.name)} alt={img.name} loading="lazy" />
                <span class="archive-name">{img.name}</span>
              </button>
            )}</For>
          </div>
        }>
          {(name) => (
            <div class="archive-image">
              <Button variant="ghost" onClick={() => setCurrent(null)}>{t('archive.back')}</Button>
              <img src={cache.get(name()) ?? imageUrl(name())} alt={name()} />
            </div>
          )}
        </Show>
      </Show>
    </div>
  )
}
