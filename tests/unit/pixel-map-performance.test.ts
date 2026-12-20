import { describe, expect, it } from 'vitest'
import { generatePixelMap } from '../../src/domain/layout/pixel-map'

describe('large PixelMap topology', () => {
  it('generates a large map without quadratic chain lookup', () => {
    const started = performance.now()
    const map = generatePixelMap({ columns: 100, rows: 100, pattern: 'serpentine-row', disabledPanels: [] })
    const durationMs = performance.now() - started
    expect(map.activePanelCount).toBe(10_000)
    expect(map.chains).toHaveLength(100)
    expect(durationMs).toBeLessThan(250)
  })
})
