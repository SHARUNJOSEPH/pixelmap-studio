import { describe, expect, it } from 'vitest'
import { reviewedProductProfiles, getReviewedProfile } from '../../src/domain/led/reviewed-product-profiles'

describe('reviewed product profiles', () => {
  it('includes representative company products with source evidence', () => {
    expect(reviewedProductProfiles.map((profile) => profile.id)).toContain('gloshine-lm3-91')
    const profile = getReviewedProfile('gloshine-lm3-91')
    expect(profile?.cabinetPixelWidth).toBe(128)
    expect(profile?.power?.basis).toBe('watts-per-square-metre')
    expect(profile?.evidence.length).toBeGreaterThan(0)
  })

  it('keeps unverified measurements visibly unverified', () => {
    const profile = getReviewedProfile('user-supplied-2025-measurement')
    expect(profile?.power?.reviewState).toBe('unverified')
    expect(profile?.power?.basis).toBe('unknown')
  })

  it('captures verified cabinet variants from the company PDF library', () => {
    const absen = getReviewedProfile('absen-d4v-4-8-500')
    expect(absen?.cabinetPixelWidth).toBe(104)
    expect(absen?.support?.panelWeightKg).toBe(9.5)
    expect(absen?.power?.maximumWatts).toBe(750)
    expect(absen?.evidence[0].label).toBe('Absen D4V specification')

    const xl = getReviewedProfile('unilumin-ugmii03-3-9-xl-500x1000')
    expect(xl?.cabinetHeightM).toBe(1)
    expect(xl?.cabinetPixelHeight).toBe(256)
    expect(xl?.power?.typicalWatts).toBe(100)
  })
})

