import { describe, expect, it } from 'vitest'
import { getReviewedProfile } from '../../src/domain/led/reviewed-product-profiles'
import { applyHardwareProfileToBuilder } from '../../src/features/screen-builder/profile-to-builder'

describe('hardware profile to builder mapping', () => {
  it('fills cabinet and power values from the selected reviewed profile', () => {
    const profile = getReviewedProfile('gloshine-lm3-91')!
    const result = applyHardwareProfileToBuilder(profile)
    expect(result.cabinetWidthM).toBe(0.5)
    expect(result.cabinetHeightM).toBe(0.5)
    expect(result.cabinetPixelWidth).toBe(128)
    expect(result.cabinetPixelHeight).toBe(128)
    expect(result.powerBasis).toBe('watts-per-square-metre')
    expect(result.powerMaximum).toBe(650)
    expect(result.powerTypical).toBe(325)
  })

  it('preserves unverified profile state instead of upgrading it', () => {
    const profile = getReviewedProfile('user-supplied-2025-measurement')!
    expect(applyHardwareProfileToBuilder(profile).powerBasis).toBe('unknown')
    expect(applyHardwareProfileToBuilder(profile).powerConfidence).toBe('unverified')
  })
})

