import type { HardwareProfile } from '../../domain/led/profile-types'

export type HardwareProfileBuilderValues = {
  cabinetWidthM?: number
  cabinetHeightM?: number
  cabinetPixelWidth?: number
  cabinetPixelHeight?: number
  powerBasis: NonNullable<HardwareProfile['power']>['basis']
  powerConfidence: NonNullable<HardwareProfile['power']>['reviewState']
  powerMaximum?: number
  powerTypical?: number
}

/** Maps product data into editable builder values without inventing missing data. */
export function applyHardwareProfileToBuilder(profile: HardwareProfile): HardwareProfileBuilderValues {
  const power = profile.power
  return {
    cabinetWidthM: profile.cabinetWidthM,
    cabinetHeightM: profile.cabinetHeightM,
    cabinetPixelWidth: profile.cabinetPixelWidth,
    cabinetPixelHeight: profile.cabinetPixelHeight,
    powerBasis: power?.basis ?? 'unknown',
    powerConfidence: power?.reviewState ?? 'unverified',
    powerMaximum: power?.maximumWatts,
    powerTypical: power?.typicalWatts,
  }
}
