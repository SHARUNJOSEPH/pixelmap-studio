import { init as initWebAnalytics, trackEvent as trackWebEvent } from '@aptabase/web'
import { detectRuntime, type RuntimeKind } from './runtime-capabilities'

export const APTABASE_APP_KEY = 'A-US-4851614753'
export const PIXELMAP_APP_VERSION = '0.1.0'

export type AnalyticsProperties = Record<string, string | number>

export type AnalyticsTransport = {
  initWeb: (appKey: string, options: { appVersion: string; isDebug: boolean }) => void
  trackWeb: (eventName: string, props?: AnalyticsProperties) => Promise<void>
  trackTauri: (eventName: string, props?: AnalyticsProperties) => Promise<void>
  detectRuntimeKind: () => RuntimeKind
  isTestEnv: () => boolean
  isDebugEnv: () => boolean
}

const defaultTransport: AnalyticsTransport = {
  initWeb: (appKey, options) => {
    initWebAnalytics(appKey, options)
  },
  trackWeb: (eventName, props) => trackWebEvent(eventName, props),
  trackTauri: async (eventName, props) => {
    const mod = await import('@aptabase/tauri')
    await mod.trackEvent(eventName, props)
  },
  detectRuntimeKind: () => detectRuntime().runtime,
  isTestEnv: () => {
    const env = import.meta.env as Record<string, unknown> | undefined
    return env?.MODE === 'test' || Boolean(env?.VITEST)
  },
  isDebugEnv: () => Boolean(import.meta.env?.DEV),
}

let activeTransport: AnalyticsTransport = defaultTransport
let initialized = false
let webReady = false

function resolveAppKey(): string {
  const configured = (import.meta.env as Record<string, unknown> | undefined)?.VITE_APTABASE_APP_KEY
  return typeof configured === 'string' && configured.trim() ? configured.trim() : APTABASE_APP_KEY
}

function sanitizeProperties(props?: AnalyticsProperties): AnalyticsProperties | undefined {
  if (!props) return undefined
  const cleaned: AnalyticsProperties = {}
  for (const [key, value] of Object.entries(props)) {
    if (typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value))) {
      cleaned[key] = value
    }
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined
}

export function configureAnalyticsTransportForTests(transport?: Partial<AnalyticsTransport>): void {
  activeTransport = transport ? { ...defaultTransport, ...transport } : defaultTransport
  initialized = false
  webReady = false
}

export function initAnalytics(): boolean {
  if (initialized) return true
  if (activeTransport.isTestEnv()) return false

  const runtime = activeTransport.detectRuntimeKind()
  if (runtime === 'unknown') return false

  initialized = true
  if (runtime === 'tauri') {
    // Tauri's Rust plugin initializes Aptabase and emits `app_started` on RunEvent::Ready.
    return true
  }

  try {
    activeTransport.initWeb(resolveAppKey(), {
      appVersion: PIXELMAP_APP_VERSION,
      isDebug: activeTransport.isDebugEnv(),
    })
    webReady = true
    void trackAnalyticsEvent('app_started', { runtime: 'browser' })
    return true
  } catch {
    webReady = false
    return false
  }
}

export async function trackAnalyticsEvent(eventName: string, props?: AnalyticsProperties): Promise<void> {
  if (!eventName.trim() || activeTransport.isTestEnv()) return

  const runtime = activeTransport.detectRuntimeKind()
  if (runtime === 'unknown') return

  const safeProps = sanitizeProperties(props)
  try {
    if (runtime === 'tauri') {
      await activeTransport.trackTauri(eventName, safeProps)
      return
    }
    if (!initialized) initAnalytics()
    if (!webReady) return
    await activeTransport.trackWeb(eventName, safeProps)
  } catch {
    // Analytics must never interrupt offline-first planning workflows.
  }
}
