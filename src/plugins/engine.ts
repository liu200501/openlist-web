import { get, post } from '~/api/http'
import { createSignal } from 'solid-js'
import type { PluginIn, PluginItem, PluginMenuItem, PluginOut, PluginPermission } from './types'

const KEY = 'olw.plugins_enabled'
const MAX_PLUGINS = 8
const DISALLOWED: PluginPermission[] = ['fs:write', 'network:fetch']

const [enabled, setEnabledSignal] = createSignal(readEnabled())
const [menuItems, setMenuItems] = createSignal<PluginMenuItem[]>([])
export { enabled, menuItems }

function readEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}
export function setEnabled(on: boolean): void {
  setEnabledSignal(on)
  try {
    localStorage.setItem(KEY, on ? '1' : '0')
  } catch {
    // storage blocked: the in-memory setting still applies until reload
  }
  if (on) void start()
  else stop()
}

let worker: Worker | null = null
let fetching = false

/**
 * Starts the sandbox only when the user has explicitly enabled plugins. When disabled (the default) there is no Worker,
 * no `/public/plugins` request and no listeners: zero runtime cost. Run every turn is capped at a small plugin count.
 */
export async function start(): Promise<void> {
  if (!enabled() || worker || fetching) return
  fetching = true
  try {
    const r = await get<PluginItem[]>('/public/plugins', undefined)
    fetching = false
    if (r.code !== 200 || !Array.isArray(r.data) || !r.data.length) return
    const safe = r.data
      .filter((p) => p.enabled !== false && !p.high_privilege && p.script_content)
      .filter((p) => !(p.permissions ?? []).some((x) => DISALLOWED.includes(x)))
      .slice(0, MAX_PLUGINS)
    if (!safe.length) return

    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<PluginOut>) => void onMessage(e.data)
    worker.postMessage({ t: 'init', plugins: safe })
    for (const p of safe) worker.postMessage({ t: 'invoke', id: p.id } satisfies PluginIn)
  } catch {
    fetching = false
  }
}

export function stop(): void {
  worker?.terminate()
  worker = null
  setMenuItems([])
}

async function onMessage(m: PluginOut): Promise<void> {
  if (m.t === 'registerMenu') {
    setMenuItems(m.items)
  } else if (m.t === 'notify') {
    const { toast } = await import('~/ui/Toast')
    toast.info(m.message)
  } else if (m.t === 'fetch' && worker) {
    // Only same-origin /api paths are allowed; a plugin can never reach an arbitrary host or read the token.
    const url = m.url.startsWith('/api') ? m.url : null
    const r = url ? await post<unknown>(url.slice(4), m.body) : null
    worker.postMessage({ t: 'fetchResult', id: m.id, ok: !!r && r.code === 200, status: r?.code ?? 0, data: r?.data ?? null } satisfies PluginIn)
  }
}

/** Invoked from the UI when a plugin-provided menu item is chosen. */
export function invokePlugin(id: string): void {
  worker?.postMessage({ t: 'invoke', id } satisfies PluginIn)
}
