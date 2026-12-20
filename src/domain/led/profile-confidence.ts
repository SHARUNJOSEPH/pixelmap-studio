import type { GeometryFamily, HardwareProfile, ProfileReviewState } from './profile-types'

export type ProfilePlanningResult = {
  allowed: boolean
  status: 'planning' | 'blocked'
  warnings: string[]
}

const nonRectangular = new Set<GeometryFamily>([
  'flexible', 'transparent-mesh', 'floor-sports', 'poster', 'interactive', 'spherical', 'custom',
])

function isReviewed(state: ProfileReviewState | undefined): boolean {
  return state === 'confirmed' || state === 'installer-confirmed'
}

export function validateProfileForPlanning(profile: HardwareProfile): ProfilePlanningResult {
  const warnings: string[] = []
  if (!profile.evidence.length) warnings.push('No source evidence is attached to this hardware profile.')
  if (nonRectangular.has(profile.geometry) && !profile.cabinetWidthM && !profile.cabinetHeightM) {
    warnings.push('This geometry requires a reviewed footprint or custom geometry definition.')
  }
  if (profile.power && !isReviewed(profile.power.reviewState)) warnings.push('Power values are not confirmed for engineering planning.')
  if (profile.processor && !isReviewed(profile.processor.reviewState)) warnings.push('Processor limits are not confirmed for engineering planning.')
  if (profile.support && !isReviewed(profile.support.reviewState)) warnings.push('Support values are not confirmed for engineering planning.')
  return { allowed: warnings.length === 0, status: warnings.length === 0 ? 'planning' : 'blocked', warnings }
}

export function createProfileSnapshot(profile: HardwareProfile): HardwareProfile {
  return structuredClone(profile)
}

