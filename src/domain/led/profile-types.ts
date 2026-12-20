export type GeometryFamily =
  | 'rectangular'
  | 'xl'
  | 'flexible'
  | 'transparent-mesh'
  | 'floor-sports'
  | 'poster'
  | 'interactive'
  | 'spherical'
  | 'custom'

export type MeasurementBasis = 'watts-per-square-metre' | 'watts-per-panel' | 'watts-per-set' | 'unknown'
export type ProfileReviewState = 'confirmed' | 'inferred' | 'unverified' | 'installer-confirmed'

export type SourceEvidence = {
  sourceId: string
  label: string
  url?: string
  path?: string
  page?: string
  documentTitle?: string
  revision?: string
  sourceDate?: string
  retrievedAt?: string
  sha256?: string
  field?: string
  rawValue?: string
  normalizedValue?: string | number
  unit?: string
  transformation?: string
  reviewer?: string
  notes?: string
}

export type PanelDisplayProfile = {
  pitchHorizontalMm?: number
  pitchVerticalMm?: number
  ledPackage?: string
  brightnessNits?: number
  refreshRateHz?: number
  viewingAngleHorizontalDeg?: number
  viewingAngleVerticalDeg?: number
  scanMethod?: string
  grayscaleBits?: number
  ipRatingFront?: string
  ipRatingRear?: string
  operatingTemperatureMinC?: number
  operatingTemperatureMaxC?: number
  operatingHumidityMinPercent?: number
  operatingHumidityMaxPercent?: number
  serviceAccess?: 'front' | 'rear' | 'front-rear' | 'unknown'
  transparencyPercent?: number
}

export type PowerProfile = {
  basis: MeasurementBasis
  maximumWatts?: number
  typicalWatts?: number
  standbyWatts?: number
  voltageV?: number
  reviewState: ProfileReviewState
  evidence: SourceEvidence[]
}

export type ProcessorProfile = {
  model: string
  maximumPixels: number
  maximumPixelsPerPort?: number
  outputPorts: number
  sparePortsRecommended: number
  reviewState: ProfileReviewState
  evidence: SourceEvidence[]
}

export type SupportProfile = {
  panelWeightKg?: number
  panelDepthM?: number
  maximumWindSpeedMps?: number
  supportNotes?: string
  reviewState: ProfileReviewState
  evidence: SourceEvidence[]
}

export type HardwareProfile = {
  id: string
  manufacturer: string
  model: string
  geometry: GeometryFamily
  cabinetWidthM?: number
  cabinetHeightM?: number
  cabinetDepthM?: number
  cabinetPixelWidth?: number
  cabinetPixelHeight?: number
  display?: PanelDisplayProfile
  power?: PowerProfile
  processor?: ProcessorProfile
  support?: SupportProfile
  evidence: SourceEvidence[]
}

