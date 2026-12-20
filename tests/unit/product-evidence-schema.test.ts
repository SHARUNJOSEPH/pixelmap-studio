import { describe, expect, it } from 'vitest'
import { reviewedProductProfiles } from '../../src/domain/led/reviewed-product-profiles'

describe('reviewed product evidence', () => {
  it('keeps source hashes and raw wording for the first audited batch', () => {
    const ids = ['gloshine-lm3-91', 'unilumin-ugmii03-3-9', 'absen-d4v-4-8-500', 'absen-pl4-8w-lite-500', 'dicolor-ut390-500', 'unilumin-ugmii-4-8-500', 'unilumin-ugmii-4-8-xl-500x1000', 'dicolor-ut390-1000x500']
    for (const id of ids) {
      const profile = reviewedProductProfiles.find((item) => item.id === id)
      expect(profile).toBeDefined()
      expect(profile?.evidence[0]?.path).toBeTruthy()
      expect(profile?.evidence[0]?.sha256).toMatch(/^[A-F0-9]{64}$/)
      expect(profile?.evidence[0]?.rawValue).toBeTruthy()
    }
  })

  it('represents UT390 rectangular pitch and transparency explicitly', () => {
    const profile = reviewedProductProfiles.find((item) => item.id === 'dicolor-ut390-500')
    expect(profile?.display?.pitchHorizontalMm).toBe(3.96)
    expect(profile?.display?.pitchVerticalMm).toBe(7.81)
    expect(profile?.display?.transparencyPercent).toBe(50)
  })

  it('keeps XL cabinet pixel geometry proportional to the source sheet', () => {
    const standard = reviewedProductProfiles.find((item) => item.id === 'unilumin-ugmii-4-8-500')
    const xl = reviewedProductProfiles.find((item) => item.id === 'unilumin-ugmii-4-8-xl-500x1000')
    expect(xl?.cabinetPixelWidth).toBe(standard?.cabinetPixelWidth)
    expect(xl?.cabinetPixelHeight).toBe((standard?.cabinetPixelHeight ?? 0) * 2)
    expect(xl?.power?.maximumWatts).toBe((standard?.power?.maximumWatts ?? 0) * 2)
  })
})
