export function calculatePixelMapAreaM2(input: { columns: number; rows: number; screenWidthM?: number; screenHeightM?: number; cabinetWidthM?: number; cabinetHeightM?: number }): number {
  if (input.screenWidthM !== undefined && input.screenHeightM !== undefined && input.screenWidthM > 0 && input.screenHeightM > 0) return input.screenWidthM * input.screenHeightM
  if (input.cabinetWidthM !== undefined && input.cabinetHeightM !== undefined && input.cabinetWidthM > 0 && input.cabinetHeightM > 0) return input.columns * input.rows * input.cabinetWidthM * input.cabinetHeightM
  return input.columns * input.rows * 0.25
}
