import { describe, expect, it } from 'vitest'
import { createDefaultPixelMapSettings, normalizePixelMapSettings } from '../../src/features/pixel-map/pixel-map-settings-model'

describe('project power assumptions', () => {
  it('provides a blocked-by-default power profile until the source is selected', () => {
    expect(createDefaultPixelMapSettings()).toMatchObject({ powerBasis: 'unknown', powerConfidence: 'unverified', powerMaximum: 0, powerTypical: 0, powerVoltageV: 230, powerDesignMargin: 0.2 })
  })

  it('normalizes power margin and voltage', () => {
    const result = normalizePixelMapSettings({ ...createDefaultPixelMapSettings(), powerVoltageV: 0, powerDesignMargin: -1, powerMaximum: -10, powerTypical: -4 })
    expect(result).toMatchObject({ powerVoltageV: 230, powerDesignMargin: 0, powerMaximum: 0, powerTypical: 0 })
  })
})

