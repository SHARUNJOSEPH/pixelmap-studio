export type PixelMapEngineeringInput = { panelCount: number; panelsPerChain: number; dataPorts: number; sparePorts?: number }
export type PixelMapEngineeringPlan = { chainsRequired: number; activePorts: number; availableActivePorts: number; status: 'planning' | 'blocked'; warnings: string[] }

export function planPixelMapChains(input: PixelMapEngineeringInput): PixelMapEngineeringPlan {
  const warnings: string[] = []
  if (input.panelCount <= 0 || input.panelsPerChain <= 0 || input.dataPorts <= 0 || (input.sparePorts ?? 0) < 0 || (input.sparePorts ?? 0) >= input.dataPorts) {
    return { chainsRequired: 0, activePorts: 0, availableActivePorts: 0, status: 'blocked', warnings: ['Panel, chain, and port inputs must be valid positive values.'] }
  }
  const chainsRequired = Math.ceil(input.panelCount / input.panelsPerChain)
  const availableActivePorts = input.dataPorts - (input.sparePorts ?? 0)
  if (chainsRequired > availableActivePorts) warnings.push('Active chain count exceeds available data ports.')
  return { chainsRequired, activePorts: chainsRequired, availableActivePorts, status: warnings.length ? 'blocked' : 'planning', warnings }
}

export type PortAssignmentInput = { chainsRequired: number; dataPorts: number; sparePorts?: number }
export type PortAssignment = { chain: number; port: number }
export type PortAssignmentResult = { assignments: PortAssignment[]; sparePorts: number[]; status: 'planning' | 'blocked'; warnings: string[] }

export function assignChainsToPorts(input: PortAssignmentInput): PortAssignmentResult {
  const spareCount = input.sparePorts ?? 0
  const activePorts = input.dataPorts - spareCount
  if (input.chainsRequired <= 0 || input.dataPorts <= 0 || spareCount < 0 || spareCount >= input.dataPorts || input.chainsRequired > activePorts) {
    return { assignments: [], sparePorts: [], status: 'blocked', warnings: ['Chains cannot be assigned within the available active ports.'] }
  }
  const assignments = Array.from({ length: input.chainsRequired }, (_, index) => ({ chain: index + 1, port: index + 1 }))
  const sparePorts = Array.from({ length: input.dataPorts - input.chainsRequired }, (_, index) => input.chainsRequired + index + 1)
  return { assignments, sparePorts, status: 'planning', warnings: [] }
}

