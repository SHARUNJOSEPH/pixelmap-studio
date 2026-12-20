export type SupportPlanInput = {
  panelCount: number
  panelWeightKg: number
  additionalStructureWeightKg?: number
  safetyFactor: number
}

export type SupportPlan = {
  status: 'planning' | 'blocked'
  displayWeightKg: number
  designWeightKg: number
  warnings: string[]
}

export function calculateSupportPlan(input: SupportPlanInput): SupportPlan {
  const warnings: string[] = []
  if (input.panelCount <= 0 || input.panelWeightKg < 0 || input.safetyFactor < 1) {
    return { status: 'blocked', displayWeightKg: 0, designWeightKg: 0, warnings: ['Support inputs are incomplete or invalid.'] }
  }
  const displayWeightKg = input.panelCount * input.panelWeightKg + (input.additionalStructureWeightKg ?? 0)
  const designWeightKg = displayWeightKg * input.safetyFactor
  if (input.panelWeightKg === 0) warnings.push('Panel weight is zero and must be confirmed before structural planning.')
  return { status: warnings.length ? 'blocked' : 'planning', displayWeightKg, designWeightKg, warnings }
}

