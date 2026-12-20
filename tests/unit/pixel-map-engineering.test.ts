import { describe, expect, it } from 'vitest'
import { planPixelMapChains, type PixelMapEngineeringInput } from '../../src/domain/layout/pixel-map-engineering'

describe('PixelMap engineering plan', () => {
  it('splits active panels into bounded chains and reserves spare ports', () => {
    const input: PixelMapEngineeringInput = {
      panelCount: 72,
      panelsPerChain: 12,
      dataPorts: 8,
      sparePorts: 1,
    }
    const result = planPixelMapChains(input)
    expect(result.chainsRequired).toBe(6)
    expect(result.activePorts).toBe(6)
    expect(result.availableActivePorts).toBe(7)
    expect(result.status).toBe('planning')
  })

  it('blocks a plan when the active port capacity is insufficient', () => {
    const result = planPixelMapChains({ panelCount: 72, panelsPerChain: 12, dataPorts: 5, sparePorts: 1 })
    expect(result.status).toBe('blocked')
    expect(result.warnings).toContain('Active chain count exceeds available data ports.')
  })

  it('blocks invalid chain inputs instead of guessing', () => {
    expect(planPixelMapChains({ panelCount: 72, panelsPerChain: 0, dataPorts: 8, sparePorts: 1 }).status).toBe('blocked')
  })
})

