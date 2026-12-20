import { describe, expect, it } from 'vitest'
import { calculateProjectPowerLoad, type ProjectPowerSettings } from '../../src/domain/led/project-power-load'

const confirmed: ProjectPowerSettings = {
  basis: 'watts-per-square-metre',
  maximum: 650,
  typical: 325,
  confidence: 'confirmed',
  voltageV: 230,
  designMargin: 0.2,
}

describe('project power/load planning', () => {
  it('calculates maximum, typical, planned watts, and current', () => {
    const result = calculateProjectPowerLoad({ areaM2: 18, panelCount: 72, profile: confirmed })
    expect(result.status).toBe('planning')
    expect(result.maximumWatts).toBe(11700)
    expect(result.typicalWatts).toBe(5850)
    expect(result.plannedMaximumWatts).toBe(14040)
    expect(result.maximumCurrentA).toBeCloseTo(61.043478)
  })

  it('keeps per-panel measurements separate from area measurements', () => {
    const result = calculateProjectPowerLoad({ areaM2: 18, panelCount: 72, profile: { ...confirmed, basis: 'watts-per-panel', maximum: 150, typical: 50 } })
    expect(result.maximumWatts).toBe(10800)
    expect(result.typicalWatts).toBe(3600)
  })

  it('blocks unverified or unknown measurements', () => {
    const result = calculateProjectPowerLoad({ areaM2: 18, panelCount: 72, profile: { ...confirmed, basis: 'unknown', confidence: 'unverified' } })
    expect(result.status).toBe('blocked')
    expect(result.warnings).toContain('Power measurement basis or confidence is not confirmed.')
  })
})

