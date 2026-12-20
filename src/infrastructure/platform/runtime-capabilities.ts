export type RuntimeKind = 'browser' | 'tauri' | 'unknown'

export type RuntimeCapabilities = {
  runtime: RuntimeKind
  filesystem: boolean
  nativeDialogs: boolean
  backgroundWorkers: boolean
  offline: boolean
}

type TauriGlobal = { __TAURI_INTERNALS__?: unknown }

export function detectRuntime(environment: TauriGlobal & { Worker?: unknown } = globalThis): RuntimeCapabilities {
  const tauri = Boolean(environment.__TAURI_INTERNALS__)
  const workers = typeof environment.Worker === 'function'
  return {
    runtime: tauri ? 'tauri' : workers ? 'browser' : 'unknown',
    filesystem: tauri,
    nativeDialogs: tauri,
    backgroundWorkers: workers,
    offline: true,
  }
}
