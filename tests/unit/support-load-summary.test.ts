import { describe, expect, it } from 'vitest'
import { calculateProjectSupportLoad, type ProjectSupportSettings } from '../../src/domain/led/project-support-load'

const confirmed: ProjectSupportSettings = {
  panelWeightKg: 6.4,
  additionalStructureWeightKg: 180,
  safetyFactor: 1.5,
  confidence: 'confirmed',
}

describe('structural support planning', () => {
  it('separates display weight from conservative design weight', () => {
    const result = calculateProjectSupportLoad({ panelCount: 72, profile: confirmed })
    expect(result.status).toBe('planning')
    expect(result.displayWeightKg).toBeCloseTo(640.8)
    expect(result.designWeightKg).toBeCloseTo(961.2)
  })

  it('blocks unverified support values', () => {
    const result = calculateProjectSupportLoad({ panelCount: 72, profile: { ...confirmed, confidence: 'unverified' } })
    expect(result.status).toBe('blocked')
    expect(result.warnings).toContain('Support values or confidence are not confirmed.')
  })

  it('rejects a safety factor below one', () => {
    const result = calculateProjectSupportLoad({ panelCount: 72, profile: { ...confirmed, safetyFactor: 0.8 } })
    expect(result.status).toBe('blocked')
  })
})

