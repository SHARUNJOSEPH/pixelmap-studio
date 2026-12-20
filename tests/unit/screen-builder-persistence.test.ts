import { describe, expect, it } from 'vitest'
import { buildProjectScreen } from '../../src/features/screen-builder/screen-builder-model'

describe('screen builder persistence model', () => {
  it('maps measured inputs and calculated cabinet layout into a project screen', () => {
    const screen = buildProjectScreen({
      id: 'screen-1', name: 'Main wall', widthM: 6, heightM: 3, pitchMm: 3.9,
      cabinetWidthM: 0.5, cabinetHeightM: 0.5, cabinetPixelWidth: 128, cabinetPixelHeight: 128,
    }, { cabinetColumns: 12, cabinetRows: 6 })

    expect(screen).toEqual({
      id: 'screen-1', name: 'Main wall', geometry: 'rectangular', widthM: 6, heightM: 3, pitchMm: 3.9,
      cabinetColumns: 12, cabinetRows: 6, cabinetWidthM: 0.5, cabinetHeightM: 0.5, cabinetPixelWidth: 128, cabinetPixelHeight: 128,
    })
  })
})

