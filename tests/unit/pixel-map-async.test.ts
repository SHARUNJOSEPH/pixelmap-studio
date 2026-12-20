import { describe, expect, it } from 'vitest'
import { generatePixelMapAsync } from '../../src/domain/layout/pixel-map-async'

describe('pixel map worker boundary', () => {
  it('falls back to the domain generator when workers are unavailable', async () => {
    const map = await generatePixelMapAsync({ columns: 12, rows: 6, pattern: 'row-major', disabledPanels: [] })
    expect(map.activePanelCount).toBe(72)
  })
})

