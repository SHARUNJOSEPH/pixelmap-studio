export type WiringEngineeringSnapshot = {
  // 2 · Signal & processor plan
  confidence: string
  processorModel: string
  refreshRateHz: number
  bitDepth: number
  effectiveMaximumPixels: number
  effectivePixelsPerPort: number
  rigUnitCount?: number
  rigCombinedMaxPixels?: number
  rigCombinedActivePorts?: number
  portSummary?: string
  canvasCapacity?: string
  minInputPx?: string
  maximumPixels: number
  maximumPixelsPerPort: number
  outputPorts: number
  sparePorts: number
  pixelLoad: number
  utilizationPct: number
  portsRequired: number
  activePorts: number
  processorNotices: string[]
  processorWarnings: string[]
  processorNote: string

  // Processor port plan
  portPlanStatus: 'planning' | 'blocked'
  requiredChains: number
  availableActivePorts: number
  portAssignments: Array<{ chain: number; port: number }>
  portSparePorts: number[]
  portPlanWarnings: string[]
  signalWarnings: string[]
  routedPortSummary?: Array<{
    processorIndex?: number
    portNumber: number
    panelCount: number
    pixels: number
  }>

  // Cable plan
  dataCables: number
  powerCables: number
  dataLengthM: number
  powerLengthM: number
  cableNote: string

  // 3 · Electrical & rigging estimate
  powerBasisLabel: string
  powerMaxW: number
  circuitAmps: number
  circuitUtilizationPct: number
  powerStatus: 'planning' | 'blocked'
  powerMaximumW?: number
  powerTypicalW?: number | null
  powerPlannedMaxW?: number
  powerCurrentA?: number
  powerWarnings: string[]
  powerNote: string

  circuitEstimate?: {
    circuitsRequired: number
    currentPerCircuitA: number
    basisLabel: string
    note: string
  }

  supportStatus: 'planning' | 'blocked'
  displayWeightKg?: number
  designWeightKg?: number
  supportWarnings: string[]
  supportNote: string
}

export function formatPowerBasisLabel(basis?: string): string {
  if (basis === 'watts-per-square-metre') return 'W/m²'
  if (basis === 'watts-per-panel') return 'W/panel'
  if (basis === 'watts-per-set') return 'W/set'
  return 'Unknown'
}

export function formatCompactNumber(value: number): string {
  return Number.isFinite(value) ? value.toLocaleString('en-US') : '0'
}
