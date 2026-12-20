export type ScreenCalculationInput = {
  widthM: number
  heightM: number
  pitchMm: number
  cabinetWidthM: number
  cabinetHeightM: number
  cabinetPixelWidth: number
  cabinetPixelHeight: number
  cabinetColumns?: number
  cabinetRows?: number
  roundingMode?: 'round-up' | 'exact' | 'manual'
  manualCabinetColumns?: number
  manualCabinetRows?: number
}

export type ScreenCalculation = {
  cabinetColumns: number
  cabinetRows: number
  cabinetCount: number
  widthPixels: number
  heightPixels: number
  totalPixels: number
  areaM2: number
  effectivePitchMm: number
  pitchLabel: string
  plannedWidthM: number
  plannedHeightM: number
  roundingMode: 'round-up' | 'exact' | 'manual'
  exactFit: boolean
  roundingWarning?: string
}

export function calculateScreen(input: ScreenCalculationInput): ScreenCalculation {
  const roundingMode = input.roundingMode ?? 'round-up'
  const widthCount = input.widthM / input.cabinetWidthM
  const heightCount = input.heightM / input.cabinetHeightM
  const exactFit = Number.isInteger(widthCount) && Number.isInteger(heightCount)
  const cabinetColumns = input.cabinetColumns ?? (roundingMode === 'manual' ? (input.manualCabinetColumns ?? Math.ceil(widthCount)) : Math.ceil(widthCount))
  const cabinetRows = input.cabinetRows ?? (roundingMode === 'manual' ? (input.manualCabinetRows ?? Math.ceil(heightCount)) : Math.ceil(heightCount))
  const widthPixels = cabinetColumns * input.cabinetPixelWidth
  const heightPixels = cabinetRows * input.cabinetPixelHeight
  const plannedWidthM = cabinetColumns * input.cabinetWidthM
  const plannedHeightM = cabinetRows * input.cabinetHeightM
  const effectivePitchMm = (plannedWidthM * 1000) / widthPixels
  const roundingWarning = roundingMode === 'exact' && !exactFit ? 'Exact geometry is not divisible by the cabinet size; procurement still uses the next complete cabinet.' : roundingMode === 'manual' && (cabinetColumns < widthCount || cabinetRows < heightCount) ? 'Manual cabinet count is smaller than the requested physical dimensions.' : undefined
  return {
    cabinetColumns,
    cabinetRows,
    cabinetCount: cabinetColumns * cabinetRows,
    widthPixels,
    heightPixels,
    totalPixels: widthPixels * heightPixels,
    areaM2: plannedWidthM * plannedHeightM,
    effectivePitchMm,
    pitchLabel: 'P' + input.pitchMm.toFixed(1),
    plannedWidthM,
    plannedHeightM,
    roundingMode,
    exactFit,
    roundingWarning,
  }
}
