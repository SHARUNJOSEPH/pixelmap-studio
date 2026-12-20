export type CableChainInput = { chain: number; port: number; panelCount: number; routeLengthM: number }
export type PixelMapCablePlanInput = { chains: CableChainInput[]; cableStandardLengthM: number; serviceLoopM: number; powerCablePerPanelM: number }
export type PixelMapCablePlan = { status: 'planning' | 'warning' | 'blocked'; dataCableCount: number; powerCableCount: number; dataLengthM: number; serviceLoopLengthM: number; totalDataLengthM: number; powerLengthM: number; warnings: string[] }

export function suggestPixelMapCablePlan(input: PixelMapCablePlanInput): PixelMapCablePlan {
  if (input.cableStandardLengthM <= 0 || input.serviceLoopM < 0 || input.powerCablePerPanelM < 0 || input.chains.some((chain) => chain.panelCount <= 0 || chain.routeLengthM <= 0)) {
    return { status: 'blocked', dataCableCount: 0, powerCableCount: 0, dataLengthM: 0, serviceLoopLengthM: 0, totalDataLengthM: 0, powerLengthM: 0, warnings: ['Cable plan inputs must be valid positive values.'] }
  }
  const dataCableCount = input.chains.reduce((sum, chain) => sum + chain.panelCount, 0)
  const powerCableCount = dataCableCount
  const dataLengthM = input.chains.reduce((sum, chain) => sum + chain.routeLengthM, 0)
  const serviceLoopLengthM = input.chains.length * input.serviceLoopM
  const powerLengthM = dataCableCount * input.powerCablePerPanelM
  const warnings = input.chains.filter((chain) => chain.routeLengthM > input.cableStandardLengthM).map((chain) => 'Chain ' + chain.chain + ' route exceeds the standard cable length.')
  return { status: warnings.length ? 'warning' : 'planning', dataCableCount, powerCableCount, dataLengthM, serviceLoopLengthM, totalDataLengthM: dataLengthM + serviceLoopLengthM, powerLengthM, warnings }
}

