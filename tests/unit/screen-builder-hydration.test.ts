import { describe, expect, it } from 'vitest'
import { screenToBuilderInputs } from '../../src/features/screen-builder/screen-builder-model'

describe('Screen Builder hydration', () => {
  it('restores saved screen and cabinet values instead of using defaults', () => {
    expect(screenToBuilderInputs({ id: 'saved', name: 'Lobby wall', geometry: 'rectangular', widthM: 8, heightM: 4, pitchMm: 2.6, cabinetColumns: 16, cabinetRows: 8, cabinetWidthM: 0.5, cabinetHeightM: 0.5, cabinetPixelWidth: 192, cabinetPixelHeight: 192 })).toEqual({ id: 'saved', name: 'Lobby wall', widthM: 8, heightM: 4, pitchMm: 2.6, cabinetWidthM: 0.5, cabinetHeightM: 0.5, cabinetPixelWidth: 192, cabinetPixelHeight: 192, roundingMode: 'round-up', manualCabinetColumns: 16, manualCabinetRows: 8 })
  })
})
