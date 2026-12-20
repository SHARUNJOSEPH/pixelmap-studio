import type { MergedPanelSpan } from '../../domain/project/project-commands'
import { normalizeMergedPanelsForGrid } from './tile-layout'

export type PixelMapCanvasModel = {
  widthPixels: number
  heightPixels: number
  columns: number
  rows: number
  panelWidthPixels: number
  panelHeightPixels: number
  panels: Array<{ key: string; column: number; row: number; colSpan: 1 | 2; rowSpan: 1 | 2; sequence: number; enabled: boolean }>
}

export function buildPixelMapCanvasModel(input: { columns: number; rows: number; panelPixelWidth: number; panelPixelHeight: number; pattern: 'row-major' | 'serpentine-row'; disabledPanels?: string[]; mergedPanels?: MergedPanelSpan[] }): PixelMapCanvasModel {
  const columns = Math.max(1, Math.floor(input.columns))
  const rows = Math.max(1, Math.floor(input.rows))
  const panelWidthPixels = Math.max(1, Math.floor(input.panelPixelWidth))
  const panelHeightPixels = Math.max(1, Math.floor(input.panelPixelHeight))
  const disabled = new Set(input.disabledPanels ?? [])
  const merged = normalizeMergedPanelsForGrid(input.mergedPanels, columns, rows)
  const mergedAnchorMap = new Map<string, MergedPanelSpan>()
  const absorbed = new Set<string>()
  for (const item of merged) {
    mergedAnchorMap.set(`${item.col},${item.row}`, item)
    for (let r = item.row; r < item.row + item.rowSpan; r += 1) {
      for (let c = item.col; c < item.col + item.colSpan; c += 1) {
        if (c !== item.col || r !== item.row) absorbed.add(`${c},${r}`)
      }
    }
  }

  const panels: PixelMapCanvasModel['panels'] = []
  let sequence = 1
  for (let row = 0; row < rows; row += 1) {
    const reverse = input.pattern === 'serpentine-row' && row % 2 === 1
    for (let offset = 0; offset < columns; offset += 1) {
      const column = reverse ? columns - offset - 1 : offset
      const key = String(column) + ',' + String(row)
      if (absorbed.has(key)) continue
      const span = mergedAnchorMap.get(key)
      const colSpan = span?.colSpan ?? 1
      const rowSpan = span?.rowSpan ?? 1
      const enabled = !disabled.has(key)
      panels.push({ key, column, row, colSpan, rowSpan, sequence: enabled ? sequence : 0, enabled })
      if (enabled) sequence += 1
    }
  }
  return { widthPixels: columns * panelWidthPixels, heightPixels: rows * panelHeightPixels, columns, rows, panelWidthPixels, panelHeightPixels, panels }
}
