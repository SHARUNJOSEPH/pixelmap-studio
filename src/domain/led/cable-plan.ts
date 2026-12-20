export type CablePlanInput = {
  panelCount: number
  panelsPerChain: number
  dataPorts: number
  sparePorts?: number
  serviceLoopPanels?: number
}

export type CablePlan = {
  status: 'planning' | 'blocked'
  chainsRequired: number
  activePortsRequired: number
  plannedPorts: number
  serviceLoopPanels: number
  warnings: string[]
}

export function suggestCablePlan(input: CablePlanInput): CablePlan {
  const warnings: string[] = []
  if (input.panelCount <= 0 || input.panelsPerChain <= 0 || input.dataPorts <= 0) {
    return { status: 'blocked', chainsRequired: 0, activePortsRequired: 0, plannedPorts: 0, serviceLoopPanels: 0, warnings: ['Cable plan inputs must be greater than zero.'] }
  }
  const chainsRequired = Math.ceil(input.panelCount / input.panelsPerChain)
  const plannedPorts = Math.max(0, input.dataPorts - (input.sparePorts ?? 0))
  if (chainsRequired > plannedPorts) warnings.push('The planned data ports cannot carry the requested panel chains.')
  return { status: warnings.length ? 'blocked' : 'planning', chainsRequired, activePortsRequired: chainsRequired, plannedPorts, serviceLoopPanels: input.serviceLoopPanels ?? 1, warnings }
}

