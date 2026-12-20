import { describe, expect, it } from 'vitest'
import { getReviewedProfile } from '../../src/domain/led/reviewed-product-profiles'
import { createDefaultPixelMapSettings } from '../../src/features/pixel-map/pixel-map-settings-model'
import { applyHardwareProfileToPixelMap } from '../../src/features/pixel-map/profile-to-pixel-map'

describe('hardware profile to PixelMap mapping', () => {
  it('carries reviewed power and support values into engineering settings', () => {
    const result = applyHardwareProfileToPixelMap(createDefaultPixelMapSettings(), getReviewedProfile('unilumin-ugmii-4-8-500')!)
    expect(result.powerBasis).toBe('watts-per-panel')
    expect(result.powerMaximum).toBe(200)
    expect(result.powerTypical).toBe(0)
    expect(result.supportPanelWeightKg).toBe(6.4)
    expect(result.powerConfidence).toBe('confirmed')
    expect(result.cabinetPixelWidth).toBe(104)
    expect(result.cabinetPixelHeight).toBe(104)
  })

  it('does not upgrade an unknown measurement basis', () => {
    const result = applyHardwareProfileToPixelMap(createDefaultPixelMapSettings(), getReviewedProfile('user-supplied-2025-measurement')!)
    expect(result.powerBasis).toBe('unknown')
    expect(result.powerConfidence).toBe('unverified')
    expect(result.powerMaximum).toBe(0)
  })
})
