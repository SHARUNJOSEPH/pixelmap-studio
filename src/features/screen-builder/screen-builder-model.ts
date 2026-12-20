import type { ScreenCalculation } from '../../domain/led/screen-calculation'
import type { ProjectScreen } from '../../domain/project/project-commands'

export type ScreenBuilderInputs = {
  id: string
  name: string
  widthM: number
  heightM: number
  pitchMm: number
  cabinetWidthM: number
  cabinetHeightM: number
  cabinetPixelWidth: number
  cabinetPixelHeight: number
  roundingMode: 'round-up' | 'exact' | 'manual'
  manualCabinetColumns: number
  manualCabinetRows: number
}

export function screenToBuilderInputs(screen: ProjectScreen): ScreenBuilderInputs {
  return { id: screen.id, name: screen.name, widthM: screen.widthM, heightM: screen.heightM, pitchMm: screen.pitchMm, cabinetWidthM: screen.cabinetWidthM ?? 0.5, cabinetHeightM: screen.cabinetHeightM ?? 0.5, cabinetPixelWidth: screen.cabinetPixelWidth ?? 128, cabinetPixelHeight: screen.cabinetPixelHeight ?? 128, roundingMode: screen.roundingMode ?? 'round-up', manualCabinetColumns: screen.manualCabinetColumns ?? screen.cabinetColumns, manualCabinetRows: screen.manualCabinetRows ?? screen.cabinetRows }
}

export function buildProjectScreen(inputs: ScreenBuilderInputs, calculation: Pick<ScreenCalculation, 'cabinetColumns' | 'cabinetRows'>): ProjectScreen {
  return {
    id: inputs.id,
    name: inputs.name.trim() || 'Main screen',
    geometry: 'rectangular',
    widthM: inputs.widthM,
    heightM: inputs.heightM,
    pitchMm: inputs.pitchMm,
    cabinetColumns: calculation.cabinetColumns,
    cabinetRows: calculation.cabinetRows,
    cabinetWidthM: inputs.cabinetWidthM,
    cabinetHeightM: inputs.cabinetHeightM,
    cabinetPixelWidth: inputs.cabinetPixelWidth,
    cabinetPixelHeight: inputs.cabinetPixelHeight,
    roundingMode: inputs.roundingMode,
    manualCabinetColumns: inputs.manualCabinetColumns,
    manualCabinetRows: inputs.manualCabinetRows,
  }
}

