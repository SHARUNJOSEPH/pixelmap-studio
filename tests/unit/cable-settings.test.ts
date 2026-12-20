import { describe, expect, it } from 'vitest'
import { createDefaultPixelMapSettings, normalizePixelMapSettings } from '../../src/features/pixel-map/pixel-map-settings-model'
import { createEmptyProject, updateProjectPixelMap } from '../../src/domain/project/project-commands'

describe('project cable assumptions', () => {
  it('provides explicit cable planning defaults', () => {
    expect(createDefaultPixelMapSettings()).toMatchObject({ cableStandardLengthM: 10, serviceLoopM: 0.5, powerCablePerPanelM: 0.8 })
  })

  it('normalizes cable assumptions to safe planning values', () => {
    const settings = normalizePixelMapSettings({ pattern: 'row-major', disabledPanels: [], panelsPerChain: 12, dataPorts: 8, sparePorts: 1, cableStandardLengthM: 0, serviceLoopM: -1, powerCablePerPanelM: -2 })
    expect(settings).toMatchObject({ cableStandardLengthM: 1, serviceLoopM: 0, powerCablePerPanelM: 0 })
  })

  it('persists cable assumptions in the project revision', () => {
    const source = createEmptyProject('Cable assumptions')
    const next = updateProjectPixelMap(source, 'screen-1', { pattern: 'row-major', disabledPanels: [], panelsPerChain: 12, dataPorts: 8, sparePorts: 1, cableStandardLengthM: 7, serviceLoopM: 0.75, powerCablePerPanelM: 0.9 })
    expect(next.pixelMaps['screen-1'].cableStandardLengthM).toBe(7)
    expect(next.revision).toBe(1)
  })
})

