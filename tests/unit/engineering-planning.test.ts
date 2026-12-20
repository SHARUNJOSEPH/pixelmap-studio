import { describe, expect, it } from 'vitest'
import { calculateProcessorLoad } from '../../src/domain/led/processor-calculation'
import { suggestCablePlan } from '../../src/domain/led/cable-plan'
import { calculateSupportPlan } from '../../src/domain/led/support-plan'

describe('engineering planning boundaries', () => {
  it('keeps processor capacity and port capacity separate', () => {
    const result = calculateProcessorLoad({ widthPixels: 1536, heightPixels: 768, maximumPixels: 1_500_000, maximumPixelsPerPort: 250_000, outputPorts: 8, sparePortsRecommended: 1 })
    expect(result.totalPixels).toBe(1_179_648)
    expect(result.portsRequired).toBe(5)
    expect(result.portsAvailable).toBe(7)
    expect(result.status).toBe('planning')
  })

  it('rejects a cable plan with insufficient data ports', () => {
    const result = suggestCablePlan({ panelCount: 72, panelsPerChain: 12, dataPorts: 4, sparePorts: 1 })
    expect(result.chainsRequired).toBe(6)
    expect(result.status).toBe('blocked')
  })

  it('separates displayed weight from conservative design weight', () => {
    const result = calculateSupportPlan({ panelCount: 72, panelWeightKg: 6.4, additionalStructureWeightKg: 180, safetyFactor: 1.5 })
    expect(result.displayWeightKg).toBeCloseTo(640.8)
    expect(result.designWeightKg).toBeCloseTo(961.2)
    expect(result.status).toBe('planning')
  })
})

