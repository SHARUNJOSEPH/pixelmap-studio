import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  APTABASE_APP_KEY,
  PIXELMAP_APP_VERSION,
  configureAnalyticsTransportForTests,
  initAnalytics,
  trackAnalyticsEvent,
} from '../../src/infrastructure/platform/analytics'

describe('Aptabase analytics integration', () => {
  afterEach(() => {
    configureAnalyticsTransportForTests()
  })

  it('uses the configured US Aptabase App Key and stays dormant in Vitest test mode by default', async () => {
    expect(APTABASE_APP_KEY).toBe('A-US-4851614753')
    expect(initAnalytics()).toBe(false)
    await expect(trackAnalyticsEvent('app_started')).resolves.toBeUndefined()
  })

  it('initializes @aptabase/web once in browser runtime and sends app_started plus sanitized events', async () => {
    const initWeb = vi.fn()
    const trackWeb = vi.fn().mockResolvedValue(undefined)
    const trackTauri = vi.fn().mockResolvedValue(undefined)

    configureAnalyticsTransportForTests({
      initWeb,
      trackWeb,
      trackTauri,
      detectRuntimeKind: () => 'browser',
      isTestEnv: () => false,
      isDebugEnv: () => false,
    })

    expect(initAnalytics()).toBe(true)
    expect(initAnalytics()).toBe(true)
    expect(initWeb).toHaveBeenCalledTimes(1)
    expect(initWeb).toHaveBeenCalledWith('A-US-4851614753', {
      appVersion: PIXELMAP_APP_VERSION,
      isDebug: false,
    })
    expect(trackWeb).toHaveBeenCalledWith('app_started', { runtime: 'browser' })

    await trackAnalyticsEvent('drawing_pack_pdf_exported', {
      pageSize: 'a3-landscape',
      pages: 4,
      ignoredNaN: Number.NaN,
    })
    expect(trackWeb).toHaveBeenLastCalledWith('drawing_pack_pdf_exported', {
      pageSize: 'a3-landscape',
      pages: 4,
    })
    expect(trackTauri).not.toHaveBeenCalled()
  })

  it('routes frontend events through Tauri IPC without re-initializing web analytics or duplicating app_started', async () => {
    const initWeb = vi.fn()
    const trackWeb = vi.fn().mockResolvedValue(undefined)
    const trackTauri = vi.fn().mockResolvedValue(undefined)

    configureAnalyticsTransportForTests({
      initWeb,
      trackWeb,
      trackTauri,
      detectRuntimeKind: () => 'tauri',
      isTestEnv: () => false,
      isDebugEnv: () => true,
    })

    expect(initAnalytics()).toBe(true)
    expect(initWeb).not.toHaveBeenCalled()
    expect(trackWeb).not.toHaveBeenCalled()
    expect(trackTauri).not.toHaveBeenCalled()

    await trackAnalyticsEvent('view_opened', { view: 'Documents' })
    expect(trackTauri).toHaveBeenCalledTimes(1)
    expect(trackTauri).toHaveBeenCalledWith('view_opened', { view: 'Documents' })
  })

  it('swallows transport failures safely so offline planning never breaks', async () => {
    configureAnalyticsTransportForTests({
      initWeb: vi.fn(),
      trackWeb: vi.fn().mockRejectedValue(new Error('network offline')),
      detectRuntimeKind: () => 'browser',
      isTestEnv: () => false,
      isDebugEnv: () => false,
    })

    initAnalytics()
    await expect(trackAnalyticsEvent('screen_saved', { hasProfile: 1 })).resolves.toBeUndefined()
    await expect(trackAnalyticsEvent('   ')).resolves.toBeUndefined()
  })
})
