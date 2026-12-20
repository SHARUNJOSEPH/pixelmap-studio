import { describe, expect, it } from 'vitest'
import { createDefaultPixelMapSettings, normalizePixelMapSettings } from '../../src/features/pixel-map/pixel-map-settings-model'

describe('PixelMap settings model', () => {
  it('provides conservative defaults for a saved screen', () => {
    expect(createDefaultPixelMapSettings()).toMatchObject({ pattern: 'row-major', disabledPanels: [], panelsPerChain: 12, dataPorts: 8, sparePorts: 1, circuitAmps: 32, circuitUtilizationLimit: 0.8 })
  })

  it('clamps invalid user input without producing negative engineering values', () => {
    expect(normalizePixelMapSettings({ ...createDefaultPixelMapSettings(), pattern: 'serpentine-row', disabledPanels: ['1,0'], panelsPerChain: 0, dataPorts: 0, sparePorts: -2, cableStandardLengthM: 0, serviceLoopM: -1, powerCablePerPanelM: -2 })).toMatchObject({ pattern: 'serpentine-row', disabledPanels: ['1,0'], panelsPerChain: 1, dataPorts: 1, sparePorts: 0, cableStandardLengthM: 1, serviceLoopM: 0, powerCablePerPanelM: 0, powerBasis: 'unknown', powerConfidence: 'unverified', powerMaximum: 0, powerTypical: 0, powerVoltageV: 230, powerDesignMargin: 0.2, supportPanelWeightKg: 0, supportStructureWeightKg: 0, supportSafetyFactor: 1.5, supportConfidence: 'unverified', circuitAmps: 32, circuitUtilizationLimit: 0.8 })
  })

  it('preserves a processor plan as project settings', () => {
    const settings = normalizePixelMapSettings({ ...createDefaultPixelMapSettings(), processorModel: 'Provisional processor', processorMaximumPixels: 1500000, processorMaximumPixelsPerPort: 250000, processorOutputPorts: 8, processorSparePorts: 1, processorConfidence: 'unverified' })
    expect(settings.processorModel).toBe('Provisional processor')
    expect(settings.processorMaximumPixelsPerPort).toBe(250000)
    expect(settings.processorConfidence).toBe('unverified')
  })

  it('preserves cabinet pixel resolution for reopened projects', () => {
    const settings = normalizePixelMapSettings({ ...createDefaultPixelMapSettings(), cabinetPixelWidth: 104, cabinetPixelHeight: 208 })
    expect(settings.cabinetPixelWidth).toBe(104)
    expect(settings.cabinetPixelHeight).toBe(208)
  })

  it('normalizes configurable circuit assumptions', () => {
    const settings = normalizePixelMapSettings({ ...createDefaultPixelMapSettings(), circuitAmps: 40, circuitUtilizationLimit: 0.75 })
    expect(settings.circuitAmps).toBe(40)
    expect(settings.circuitUtilizationLimit).toBe(0.75)
    expect(normalizePixelMapSettings({ ...createDefaultPixelMapSettings(), circuitAmps: 0, circuitUtilizationLimit: 2 }).circuitUtilizationLimit).toBe(1)
  })
})

