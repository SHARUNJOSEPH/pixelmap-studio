export type SupportConfidence = 'confirmed' | 'inferred' | 'unverified' | 'installer-confirmed'
export type ProjectSupportSettings = { panelWeightKg: number; additionalStructureWeightKg: number; safetyFactor: number; confidence: SupportConfidence }
export type ProjectSupportLoad = { status: 'planning' | 'blocked'; displayWeightKg: number; designWeightKg: number; warnings: string[] }

export function calculateProjectSupportLoad(input: { panelCount: number; profile: ProjectSupportSettings }): ProjectSupportLoad {
  const { profile } = input
  const warnings: string[] = []
  if (profile.confidence !== 'confirmed' && profile.confidence !== 'installer-confirmed') warnings.push('Support values or confidence are not confirmed.')
  if (input.panelCount <= 0 || profile.panelWeightKg < 0 || profile.additionalStructureWeightKg < 0 || profile.safetyFactor < 1) warnings.push('Support dimensions, weights, and safety factor must be valid.')
  const displayWeightKg = input.panelCount * profile.panelWeightKg + profile.additionalStructureWeightKg
  if (warnings.length) return { status: 'blocked', displayWeightKg, designWeightKg: displayWeightKg * Math.max(1, profile.safetyFactor), warnings }
  return { status: 'planning', displayWeightKg, designWeightKg: displayWeightKg * profile.safetyFactor, warnings }
}

