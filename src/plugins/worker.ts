/**
 * Plugin sandbox. Each plugin runs in this Worker, with a deliberately tiny API exposed through `postMessage`. There is
 * no `window`, no DOM, no token and no localStorage here: a plugin cannot read credentials or forge the UI, even if its
 * code is malicious. Only the message types in `types.ts` cross the boundary.
 *
 * Note: we deliberately avoid a `/// <reference lib="webworker" />` triple-slash directive — it would add WebWorker
 * globals to the whole program and break DOM code (e.g. `window.addEventListener('pagehide')`). Use a local scope type.
 */
import type { PluginIn, PluginItem, PluginOut } from './types'

type InitMsg = { t: 'init'; plugins: PluginItem[] }
type InMsg = PluginIn | InitMsg
type WorkerScope = {
  postMessage(m: PluginOut): void
  onmessage: ((e: { data: InMsg }) => void) | null
}

const ctx = self as unknown as WorkerScope
const plugins = new Map<string, { permissions: Set<string>; script: string }>()
const registered: { id: string; pluginId: string; label: string; action: 'notify' | 'refresh' }[] = []
let fetchId = 0
const pending = new Map<number, (v: { ok: boolean; status: number; data: unknown }) => void>()

const send = (m: PluginOut) => ctx.postMessage(m)

function apiFor(pluginId: string) {
  const perms = plugins.get(pluginId)?.permissions ?? new Set<string>()
  return {
    registerMenu(label: string, action: 'notify' | 'refresh', id?: string) {
      registered.push({ id: id ?? `${pluginId}-${registered.length}`, pluginId, label, action })
      send({ t: 'registerMenu', items: registered })
    },
    notify(message: string) {
      if (!perms.has('notify')) return
      send({ t: 'notify', message })
    },
    async fetch(url: string, method = 'GET', body?: unknown) {
      if (!perms.has('network:fetch')) return { ok: false, status: 403, data: null }
      const id = ++fetchId
      const p = new Promise<{ ok: boolean; status: number; data: unknown }>((resolve) => pending.set(id, resolve))
      send({ t: 'fetch', id, url, method, body })
      return p
    },
  }
}

function run(id: string) {
  const p = plugins.get(id)
  if (!p) return
  try {
    // A plugin's script body is executed as a function receiving the tiny `api` object.
    const factory = new Function('return (function(api){' + p.script + '\n})')() as (api: unknown) => void
    factory(apiFor(id))
  } catch (err) {
    send({ t: 'notify', message: `[plugin ${id}] ${String(err)}` })
  }
}

ctx.onmessage = (e) => {
  const msg = e.data
  if (msg.t === 'init') {
    for (const p of msg.plugins) {
      if (!p.script_content) continue
      plugins.set(p.id, { script: p.script_content, permissions: new Set(p.permissions ?? []) })
    }
    send({ t: 'ready', count: plugins.size })
    return
  }
  if (msg.t === 'fetchResult') {
    pending.get(msg.id)?.(msg)
    pending.delete(msg.id)
  } else if (msg.t === 'invoke') {
    run(msg.id)
  }
}
