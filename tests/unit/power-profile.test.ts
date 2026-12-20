import { describe, expect, it } from 'vitest'
import { calculatePower, type PowerProfile } from '../../src/domain/led/power-calculation'

describe('power profile calculations', () => {
  it('calculates wall power from a compatible watts-per-square-metre profile', () => {
    const profile: PowerProfile = {
      basis: 'watts-per-square-metre',
      maximum: 650,
      typical: 325,
      confidence: 'confirmed',
      source: 'Gloshine LM3.91 specification',
    }

    const result = calculatePower({ areaM2: 18, profile, voltageV: 230, designMargin: 0.2 })

    expect(result.maximumWatts).toBe(11700)
    expect(result.typicalWatts).toBe(5850)
    expect(result.plannedMaximumWatts).toBe(14040)
    expect(result.maximumAmps).toBeCloseTo(61.043478)
    expect(result.status).toBe('planning')
  })

  it('does not combine an unverified measurement into a green result', () => {
    const profile: PowerProfile = {
      basis: 'unknown',
      maximum: 750,
      confidence: 'unverified',
      source: 'User-supplied 2025 measurement',
    }

    const result = calculatePower({ areaM2: 18, profile, voltageV: 230, designMargin: 0.2 })

    expect(result.status).toBe('blocked')
    expect(result.warnings).toContain('Power measurement basis is not confirmed.')
    expect(result.maximumWatts).toBeUndefined()
  })

  it('converts per-panel power using the actual cabinet count', () => {
    const profile: PowerProfile = {
      basis: 'watts-per-panel',
      maximum: 150,
      typical: 50,
      confidence: 'confirmed',
      source: 'Unilumin UGMII03 specification',
    }

    const result = calculatePower({ panelCount: 72, profile, voltageV: 230, designMargin: 0.1 })

    expect(result.maximumWatts).toBe(10800)
    expect(result.typicalWatts).toBe(3600)
    expect(result.plannedMaximumWatts).toBe(11880)
  })
})
