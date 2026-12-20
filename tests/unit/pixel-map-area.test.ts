import { describe, expect, it } from 'vitest'
import { calculatePixelMapAreaM2 } from '../../src/features/pixel-map/pixel-map-area'

describe('PixelMap physical area', () => {
  it('uses saved screen dimensions for watts-per-square-metre planning', () => {
    expect(calculatePixelMapAreaM2({ columns: 12, rows: 6, screenWidthM: 6, screenHeightM: 3, cabinetWidthM: 0.5, cabinetHeightM: 0.5 })).toBe(18)
  })

  it('supports rectangular cabinet geometry and legacy fallback', () => {
    expect(calculatePixelMapAreaM2({ columns: 12, rows: 3, cabinetWidthM: 0.5, cabinetHeightM: 1 })).toBe(18)
    expect(calculatePixelMapAreaM2({ columns: 4, rows: 2 })).toBe(2)
  })
})
