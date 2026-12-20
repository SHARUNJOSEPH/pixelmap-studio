export type PowerMeasurementBasis = 'watts-per-square-metre' | 'watts-per-panel' | 'watts-per-set' | 'unknown'
export type PowerConfidence = 'confirmed' | 'inferred' | 'unverified' | 'installer-confirmed'
export type ProjectPowerSettings = { basis: PowerMeasurementBasis; maximum?: number; typical?: number; setCount?: number; confidence: PowerConfidence; voltageV: number; designMargin: number }
export type ProjectPowerLoadInput = { areaM2: number; panelCount: number; profile: ProjectPowerSettings }
export type ProjectPowerLoad = { status: 'planning' | 'blocked'; maximumWatts?: number; typicalWatts?: number; plannedMaximumWatts?: number; maximumCurrentA?: number; warnings: string[] }

export function calculateProjectPowerLoad(input: ProjectPowerLoadInput): ProjectPowerLoad {
  const { profile } = input
  const warnings: string[] = []
  if (profile.basis === 'unknown' || (profile.confidence !== 'confirmed' && profile.confidence !== 'installer-confirmed')) warnings.push('Power measurement basis or confidence is not confirmed.')
  if (profile.voltageV <= 0 || profile.designMargin < 0) warnings.push('Voltage and design margin must be valid positive values.')
  const quantity = profile.basis === 'watts-per-square-metre' ? input.areaM2 : profile.basis === 'watts-per-panel' ? input.panelCount : profile.basis === 'watts-per-set' ? profile.setCount : undefined
  if (quantity === undefined || quantity <= 0 || profile.maximum === undefined) warnings.push('Power profile does not contain a compatible quantity and maximum value.')
  if (warnings.length) return { status: 'blocked', warnings }
  const maximumWatts = profile.maximum! * quantity!
  const typicalWatts = profile.typical === undefined ? undefined : profile.typical * quantity!
  const plannedMaximumWatts = Math.round(maximumWatts * (1 + profile.designMargin))
  return { status: 'planning', maximumWatts, typicalWatts, plannedMaximumWatts, maximumCurrentA: plannedMaximumWatts / profile.voltageV, warnings }
}

