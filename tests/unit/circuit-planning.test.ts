import { describe, expect, it } from 'vitest'
import { planPowerCircuits } from '../../src/domain/led/circuit-planning'

describe('power circuit planning', () => {
  it('splits a planned load across circuits using a utilization limit', () => {
    const plan = planPowerCircuits({ plannedMaximumWatts: 14040, voltageV: 230, circuitAmps: 32, utilizationLimit: 0.8 })
    expect(plan.status).toBe('planning')
    expect(plan.circuitsRequired).toBe(3)
    expect(plan.currentPerCircuitA).toBeCloseTo(20.35, 1)
  })

  it('blocks invalid circuit inputs', () => {
    expect(planPowerCircuits({ plannedMaximumWatts: 1000, voltageV: 230, circuitAmps: 32, utilizationLimit: 1.2 }).status).toBe('blocked')
  })
})
