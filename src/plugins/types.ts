/** Minimal, safe plugin contract. Plugins never touch the DOM, token or localStorage directly — they run in a Worker. */

export type PluginPermission = 'fs:read' | 'fs:write' | 'network:fetch' | 'notify'

export interface PluginItem {
  id: string
  name: string
  version: string
  enabled?: boolean
  high_privilege?: boolean
  permissions?: PluginPermission[]
  script_content?: string
  entry_url?: string
}

export interface PluginMenuItem {
  id: string
  pluginId: string
  label: string
  /** Only actions the host explicitly supports; no arbitrary callbacks cross the boundary. */
  action: 'notify' | 'refresh'
}

/** Messages from the Worker to the host. */
export type PluginOut =
  | { t: 'registerMenu'; items: PluginMenuItem[] }
  | { t: 'fetch'; id: number; url: string; method: string; body?: unknown }
  | { t: 'notify'; message: string }
  | { t: 'ready'; count: number }

/** Messages from the host to the Worker. */
export type PluginIn =
  | { t: 'fetchResult'; id: number; ok: boolean; status: number; data: unknown }
  | { t: 'invoke'; id: string }
