import { describe, expect, it } from 'vitest'
import { calculateScreen } from '../../src/domain/led/screen-calculation'

describe('screen calculations', () => {
  it('preserves native cabinet resolution and reports effective pitch', () => {
    const result = calculateScreen({
      widthM: 6, heightM: 3, pitchMm: 3.9, cabinetWidthM: 0.5, cabinetHeightM: 0.5,
      cabinetPixelWidth: 128, cabinetPixelHeight: 128, cabinetColumns: 12, cabinetRows: 6,
    })

    expect(result).toMatchObject({
      cabinetCount: 72,
      widthPixels: 1536,
      heightPixels: 768,
      totalPixels: 1179648,
      areaM2: 18,
      effectivePitchMm: 3.90625,
      pitchLabel: 'P3.9',
    })
  })

  it('rounds procurement quantities up when requested geometry is not divisible', () => {
    const result = calculateScreen({
      widthM: 6.01, heightM: 3.01, pitchMm: 3.9, cabinetWidthM: 0.5, cabinetHeightM: 0.5,
      cabinetPixelWidth: 128, cabinetPixelHeight: 128,
    })

    expect(result.cabinetColumns).toBe(13)
    expect(result.cabinetRows).toBe(7)
    expect(result.plannedWidthM).toBe(6.5)
    expect(result.plannedHeightM).toBe(3.5)
  })

  it('reports an exact-fit geometry without changing the cabinet count', () => {
    const result = calculateScreen({
      widthM: 6, heightM: 3, pitchMm: 3.9, cabinetWidthM: 0.5, cabinetHeightM: 0.5,
      cabinetPixelWidth: 128, cabinetPixelHeight: 128, roundingMode: 'exact',
    })

    expect(result).toMatchObject({ cabinetColumns: 12, cabinetRows: 6, exactFit: true, roundingMode: 'exact' })
    expect(result.roundingWarning).toBeUndefined()
  })

  it('exposes a warning when exact mode cannot divide the requested geometry', () => {
    const result = calculateScreen({
      widthM: 6.01, heightM: 3, pitchMm: 3.9, cabinetWidthM: 0.5, cabinetHeightM: 0.5,
      cabinetPixelWidth: 128, cabinetPixelHeight: 128, roundingMode: 'exact',
    })

    expect(result.exactFit).toBe(false)
    expect(result.roundingWarning).toContain('not divisible')
  })

  it('supports an explicit manual cabinet count', () => {
    const result = calculateScreen({
      widthM: 6, heightM: 3, pitchMm: 3.9, cabinetWidthM: 0.5, cabinetHeightM: 0.5,
      cabinetPixelWidth: 128, cabinetPixelHeight: 128, roundingMode: 'manual', manualCabinetColumns: 14, manualCabinetRows: 7,
    })

    expect(result).toMatchObject({ cabinetColumns: 14, cabinetRows: 7, roundingMode: 'manual' })
  })

  it('warns when a manual cabinet matrix is physically undersized', () => {
    const result = calculateScreen({
      widthM: 6, heightM: 3, pitchMm: 3.9, cabinetWidthM: 0.5, cabinetHeightM: 0.5,
      cabinetPixelWidth: 128, cabinetPixelHeight: 128, roundingMode: 'manual', manualCabinetColumns: 11, manualCabinetRows: 6,
    })

    expect(result.roundingWarning).toContain('smaller than the requested physical dimensions')
  })
})
