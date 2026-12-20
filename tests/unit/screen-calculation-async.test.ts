import { describe, expect, it } from 'vitest'
import { calculateScreenAsync } from '../../src/domain/led/screen-calculation-async'

describe('async screen calculation boundary', () => {
  it('falls back to the domain calculation when workers are unavailable', async () => {
    const result = await calculateScreenAsync({ widthM: 6, heightM: 3, pitchMm: 3.9, cabinetWidthM: 0.5, cabinetHeightM: 0.5, cabinetPixelWidth: 128, cabinetPixelHeight: 128 })
    expect(result.totalPixels).toBe(1_179_648)
  })

})

