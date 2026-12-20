import { describe, expect, it } from 'vitest'
import { suggestPixelMapCablePlan } from '../../src/domain/layout/cable-plan'

describe('PixelMap cable plan', () => {
  it('calculates data cables, power cables, service loops, and total length', () => {
    const result = suggestPixelMapCablePlan({
      chains: [
        { chain: 1, port: 1, panelCount: 12, routeLengthM: 7.5 },
        { chain: 2, port: 2, panelCount: 12, routeLengthM: 6.2 },
      ],
      cableStandardLengthM: 10,
      serviceLoopM: 0.5,
      powerCablePerPanelM: 0.8,
    })
    expect(result.dataCableCount).toBe(24)
    expect(result.powerCableCount).toBe(24)
    expect(result.dataLengthM).toBeCloseTo(13.7)
    expect(result.serviceLoopLengthM).toBe(1)
    expect(result.totalDataLengthM).toBeCloseTo(14.7)
    expect(result.status).toBe('planning')
  })

  it('warns when a route exceeds the standard cable length', () => {
    const result = suggestPixelMapCablePlan({ chains: [{ chain: 1, port: 1, panelCount: 12, routeLengthM: 7.5 }], cableStandardLengthM: 5, serviceLoopM: 0.5, powerCablePerPanelM: 0.8 })
    expect(result.status).toBe('warning')
    expect(result.warnings[0]).toContain('Chain 1')
  })
})

