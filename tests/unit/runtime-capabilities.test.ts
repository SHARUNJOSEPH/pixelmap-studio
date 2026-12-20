import { describe, expect, it } from 'vitest'
import { detectRuntime } from '../../src/infrastructure/platform/runtime-capabilities'

describe('runtime capabilities', () => {
  it('keeps browser mode independent from native APIs', () => {
    const result = detectRuntime({ Worker: class Worker {} })
    expect(result.runtime).toBe('browser')
    expect(result.filesystem).toBe(false)
    expect(result.nativeDialogs).toBe(false)
    expect(result.backgroundWorkers).toBe(true)
    expect(result.offline).toBe(true)
  })

  it('detects Tauri without importing a native package into the editor', () => {
    const result = detectRuntime({ __TAURI_INTERNALS__: {}, Worker: class Worker {} })
    expect(result.runtime).toBe('tauri')
    expect(result.filesystem).toBe(true)
    expect(result.nativeDialogs).toBe(true)
  })
})
