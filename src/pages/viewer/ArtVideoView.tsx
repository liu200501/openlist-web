import { onCleanup, onMount, Show, createSignal } from 'solid-js'
import { t } from '~/i18n'
import { Spinner } from '~/ui/Feedback'
import { Button } from '~/ui/Button'
import type { ViewCtx } from './context'
import { createSubtitles } from './subs'
import '~/styles/art-video.css'

type ArtInstance = { destroy: (b?: boolean) => void }

/**
 * Enhanced video player with ArtPlayer + optional HLS / MPEG-TS / danmaku / ASS. All libraries are dynamically imported,
 * so nothing lands in the entry chunk; the native <video> stays the default unless `enhanced_player` is enabled.
 */
export function ArtVideoView(props: { ctx: ViewCtx }) {
  const ctx = props.ctx
  let host!: HTMLDivElement
  let player: ArtInstance | null = null
  const [ready, setReady] = createSignal(false)
  const [failed, setFailed] = createSignal(false)
  const subs = createSubtitles(ctx)

  onMount(() => {
    let cancelled = false
    void (async () => {
      try {
        const [{ default: Artplayer }, hlsMod, tsMod, dmMod] = await Promise.all([
          import('artplayer'),
          import('hls.js').catch(() => null),
          import('mpegts.js').catch(() => null),
          import('artplayer-plugin-danmuku').catch(() => null),
        ])
        if (cancelled || !host) return
        const url = ctx.data.raw_url || ctx.link
        const isHls = /\.m3u8(\?|$)/i.test(url)
        const isTs = /\.ts(\?|$)/i.test(url)

        // ArtPlayer's Option type is strict about plugins; build the object loosely then pass it through.
        const option: Record<string, unknown> = {
          container: host,
          url,
          setting: true,
          fullscreen: true,
          pip: true,
          playbackRate: true,
          hotkey: true,
          subtitle: subs.url() ? { url: subs.url(), type: 'webvtt' } : undefined,
        }

        if (isTs && tsMod?.default) {
          const ts = tsMod.default
          option.type = 'mpegts'
          option.customType = {
            mpegts: (video: HTMLVideoElement) => {
              const p = ts.createPlayer({ type: 'mpegts', url, isLive: true })
              p.attachMediaElement(video)
              p.load()
            },
          }
        }

        const plugins: unknown[] = []
        if (isHls && hlsMod?.default?.isSupported()) {
          const Hls = hlsMod.default
          plugins.push((art: { video: HTMLVideoElement }) => {
            const h = new Hls()
            h.loadSource(url)
            h.attachMedia(art.video)
          })
        }
        const danmaku = (ctx.data as unknown as { danmaku?: string }).danmaku
        if (dmMod?.default && danmaku) {
          // The danmuku plugin factory takes its own option shape; call it loosely to avoid Option cross-checks.
          const factory = dmMod.default as unknown as (o: Record<string, unknown>) => unknown
          plugins.push(factory({ danmaku }))
        }
        if (plugins.length) option.plugins = plugins

        player = new (Artplayer as unknown as new (o: Record<string, unknown>) => ArtInstance)(option)
        setReady(true)
      } catch {
        if (!cancelled) setFailed(true)
      }
    })()
    onCleanup(() => {
      cancelled = true
      player?.destroy(false)
    })
  })

  return (
    <div class="art-video">
      <Show when={!ready() && !failed()}>
        <div class="vw-wait"><Spinner /></div>
      </Show>
      <Show when={failed()}>
        <div class="vw-card" role="alert">
          <p>{t('viewer.cant_play_hint')}</p>
          <Button variant="primary" onClick={ctx.download}>{t('act.download')}</Button>
        </div>
      </Show>
      <div ref={host} class="art-host" classList={{ hidden: failed() }} />
    </div>
  )
}
