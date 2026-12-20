import type { ProjectScreen } from '../project/project-commands'

export type StageModel = {
  widthM: number
  heightM: number
  cabinetColumns: number
  cabinetRows: number
  cabinetCount: number
  aspectRatio: number
}

export function createStageModel(screen: ProjectScreen): StageModel {
  return {
    widthM: screen.widthM,
    heightM: screen.heightM,
    cabinetColumns: screen.cabinetColumns,
    cabinetRows: screen.cabinetRows,
    cabinetCount: screen.cabinetColumns * screen.cabinetRows,
    aspectRatio: screen.widthM / screen.heightM,
  }
}
