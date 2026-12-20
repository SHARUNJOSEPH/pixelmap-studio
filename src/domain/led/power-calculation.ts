export type PowerBasis = 'watts-per-square-metre' | 'watts-per-panel' | 'watts-per-set' | 'unknown'
export type ProfileConfidence = 'confirmed' | 'inferred' | 'unverified' | 'installer-confirmed'

export type PowerProfile = {
  basis: PowerBasis
  maximum?: number
  typical?: number
  standby?: number
  confidence: ProfileConfidence
  source: string
}

export type PowerCalculationInput = {
  areaM2?: number
  panelCount?: number
  setCount?: number
  profile: PowerProfile
  voltageV: number
  designMargin: number
}

export type PowerCalculation = {
  status: 'planning' | 'blocked'
  maximumWatts?: number
  typicalWatts?: number
  plannedMaximumWatts?: number
  maximumAmps?: number
  warnings: string[]
}

function quantity(input: PowerCalculationInput): number | undefined {
  if (input.profile.basis === 'watts-per-square-metre') return input.areaM2
  if (input.profile.basis === 'watts-per-panel') return input.panelCount
  if (input.profile.basis === 'watts-per-set') return input.setCount
  return undefined
}

export function calculatePower(input: PowerCalculationInput): PowerCalculation {
  const warnings: string[] = []
  const q = quantity(input)
  if (q === undefined || input.profile.confidence === 'unverified' || input.profile.confidence === 'inferred') {
    warnings.push('Power measurement basis is not confirmed.')
    return { status: 'blocked', warnings }
  }

  const maximumWatts = input.profile.maximum === undefined ? undefined : input.profile.maximum * q
  const typicalWatts = input.profile.typical === undefined ? undefined : input.profile.typical * q
  const plannedMaximumWatts = maximumWatts === undefined ? undefined : Math.round(maximumWatts * (1 + input.designMargin))
  return {
    status: 'planning',
    maximumWatts,
    typicalWatts,
    plannedMaximumWatts,
    maximumAmps: plannedMaximumWatts === undefined ? undefined : plannedMaximumWatts / input.voltageV,
    warnings,
  }
}
