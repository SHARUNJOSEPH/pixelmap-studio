export type CircuitPlanningInput = {
  plannedMaximumWatts: number
  voltageV: number
  circuitAmps: number
  utilizationLimit: number
  phaseCount?: number
}

export type CircuitPlan = {
  status: 'planning' | 'blocked'
  totalCurrentA: number
  circuitsRequired: number
  currentPerCircuitA: number
  circuitCapacityWatts: number
  warnings: string[]
}

export function planPowerCircuits(input: CircuitPlanningInput): CircuitPlan {
  const phaseCount = input.phaseCount ?? 1
  const warnings: string[] = []
  if (input.plannedMaximumWatts <= 0 || input.voltageV <= 0 || input.circuitAmps <= 0 || input.utilizationLimit <= 0 || input.utilizationLimit > 1 || phaseCount <= 0) {
    return { status: 'blocked', totalCurrentA: 0, circuitsRequired: 0, currentPerCircuitA: 0, circuitCapacityWatts: 0, warnings: ['Circuit inputs must be positive and utilization limit must be between 0 and 1.'] }
  }
  const totalCurrentA = input.plannedMaximumWatts / input.voltageV
  const circuitCapacityWatts = input.voltageV * input.circuitAmps * input.utilizationLimit * phaseCount
  const circuitsRequired = Math.ceil(input.plannedMaximumWatts / circuitCapacityWatts)
  const currentPerCircuitA = totalCurrentA / circuitsRequired
  if (circuitsRequired > 1) warnings.push('Planned load should be distributed across multiple circuits.')
  return { status: 'planning', totalCurrentA, circuitsRequired, currentPerCircuitA, circuitCapacityWatts, warnings }
}
