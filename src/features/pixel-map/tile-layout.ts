import type { MergedPanelSpan } from '../../domain/project/project-commands'

export type ResolvedTile = {
  key: string
  col: number
  row: number
  colSpan: 1 | 2
  rowSpan: 1 | 2
  coveredKeys: string[]
  isMerged: boolean
}

export type TileSelectionActions = {
  verticalPairs: Array<[string, string]>
  horizontalPairs: Array<[string, string]>
  splitKeys: string[]
}

export function normalizeMergedPanelsForGrid(mergedPanels: MergedPanelSpan[] | undefined, columns: number, rows: number): MergedPanelSpan[] {
  if (!mergedPanels || mergedPanels.length === 0) return []
  const occupied = new Set<string>()
  const result: MergedPanelSpan[] = []
  for (const item of mergedPanels) {
    const isHorizontal = item.colSpan === 2 && item.rowSpan === 1
    const isVertical = item.colSpan === 1 && item.rowSpan === 2
    if (!isHorizontal && !isVertical) continue
    if (item.col < 0 || item.row < 0 || item.col + item.colSpan > columns || item.row + item.rowSpan > rows) continue
    const k1 = `${item.col},${item.row}`
    const k2 = isHorizontal ? `${item.col + 1},${item.row}` : `${item.col},${item.row + 1}`
    if (occupied.has(k1) || occupied.has(k2)) continue
    occupied.add(k1)
    occupied.add(k2)
    result.push({ col: item.col, row: item.row, colSpan: item.colSpan, rowSpan: item.rowSpan })
  }
  return result
}

export function resolveTileAt(col: number, row: number, mergedPanels: MergedPanelSpan[] = []): ResolvedTile {
  for (const m of mergedPanels) {
    if (col >= m.col && col < m.col + m.colSpan && row >= m.row && row < m.row + m.rowSpan) {
      const coveredKeys: string[] = []
      for (let r = m.row; r < m.row + m.rowSpan; r++) {
        for (let c = m.col; c < m.col + m.colSpan; c++) {
          coveredKeys.push(`${c},${r}`)
        }
      }
      return {
        key: `${m.col},${m.row}`,
        col: m.col,
        row: m.row,
        colSpan: m.colSpan,
        rowSpan: m.rowSpan,
        coveredKeys,
        isMerged: true,
      }
    }
  }
  const key = `${col},${row}`
  return { key, col, row, colSpan: 1, rowSpan: 1, coveredKeys: [key], isMerged: false }
}

export function resolveTilesFromKeys(keys: string[], columns: number, rows: number, mergedPanels: MergedPanelSpan[] = []): ResolvedTile[] {
  const seen = new Set<string>()
  const tiles: ResolvedTile[] = []
  for (const key of keys) {
    const [colStr, rowStr] = key.split(',')
    const col = Number(colStr)
    const row = Number(rowStr)
    if (!Number.isInteger(col) || !Number.isInteger(row) || col < 0 || row < 0 || col >= columns || row >= rows) continue
    const tile = resolveTileAt(col, row, mergedPanels)
    if (!seen.has(tile.key)) {
      seen.add(tile.key)
      tiles.push(tile)
    }
  }
  return tiles
}

export function getTileSelectionActions(selectedKeys: string[], columns: number, rows: number, mergedPanels: MergedPanelSpan[] = []): TileSelectionActions {
  const validMerged = normalizeMergedPanelsForGrid(mergedPanels, columns, rows)
  const resolved = resolveTilesFromKeys(selectedKeys, columns, rows, validMerged)
  const splitKeys = resolved.filter((tile) => tile.isMerged).map((tile) => tile.key)
  const unmerged = resolved.filter((tile) => !tile.isMerged)

  const verticalPairs: Array<[string, string]> = []
  const horizontalPairs: Array<[string, string]> = []

  if (unmerged.length === 1) {
    const only = unmerged[0]
    if (only.row + 1 < rows && !resolveTileAt(only.col, only.row + 1, validMerged).isMerged) {
      verticalPairs.push([only.key, `${only.col},${only.row + 1}`])
    } else if (only.row - 1 >= 0 && !resolveTileAt(only.col, only.row - 1, validMerged).isMerged) {
      verticalPairs.push([`${only.col},${only.row - 1}`, only.key])
    }
    if (only.col + 1 < columns && !resolveTileAt(only.col + 1, only.row, validMerged).isMerged) {
      horizontalPairs.push([only.key, `${only.col + 1},${only.row}`])
    } else if (only.col - 1 >= 0 && !resolveTileAt(only.col - 1, only.row, validMerged).isMerged) {
      horizontalPairs.push([`${only.col - 1},${only.row}`, only.key])
    }
    return { verticalPairs, horizontalPairs, splitKeys }
  }

  if (unmerged.length >= 2) {
    const selectedSet = new Set(unmerged.map((t) => t.key))

    const usedV = new Set<string>()
    const byColThenRow = [...unmerged].sort((a, b) => a.col - b.col || a.row - b.row)
    for (const tile of byColThenRow) {
      if (usedV.has(tile.key)) continue
      const belowKey = `${tile.col},${tile.row + 1}`
      if (selectedSet.has(belowKey) && !usedV.has(belowKey)) {
        usedV.add(tile.key)
        usedV.add(belowKey)
        verticalPairs.push([tile.key, belowKey])
      }
    }

    const usedH = new Set<string>()
    const byRowThenCol = [...unmerged].sort((a, b) => a.row - b.row || a.col - b.col)
    for (const tile of byRowThenCol) {
      if (usedH.has(tile.key)) continue
      const rightKey = `${tile.col + 1},${tile.row}`
      if (selectedSet.has(rightKey) && !usedH.has(rightKey)) {
        usedH.add(tile.key)
        usedH.add(rightKey)
        horizontalPairs.push([tile.key, rightKey])
      }
    }
  }

  return { verticalPairs, horizontalPairs, splitKeys }
}

export function applyMergePairs(
  pairs: Array<[string, string]>,
  orientation: 'vertical' | 'horizontal',
  mergedPanels: MergedPanelSpan[],
  disabledPanels: string[],
): { mergedPanels: MergedPanelSpan[]; disabledPanels: string[] } {
  const nextMerged = [...mergedPanels]
  const disabledSet = new Set(disabledPanels)

  for (const [keyA, keyB] of pairs) {
    const [cA, rA] = keyA.split(',').map(Number)
    const [cB, rB] = keyB.split(',').map(Number)
    const col = Math.min(cA, cB)
    const row = Math.min(rA, rB)
    const anchorKey = `${col},${row}`
    const secondaryKey = orientation === 'horizontal' ? `${col + 1},${row}` : `${col},${row + 1}`
    const bothDisabled = disabledSet.has(anchorKey) && disabledSet.has(secondaryKey)
    disabledSet.delete(anchorKey)
    disabledSet.delete(secondaryKey)
    if (bothDisabled) disabledSet.add(anchorKey)
    nextMerged.push({ col, row, colSpan: orientation === 'horizontal' ? 2 : 1, rowSpan: orientation === 'vertical' ? 2 : 1 })
  }

  return { mergedPanels: nextMerged, disabledPanels: [...disabledSet] }
}

export function applySplitTiles(
  splitKeys: string[],
  mergedPanels: MergedPanelSpan[],
  disabledPanels: string[],
): { mergedPanels: MergedPanelSpan[]; disabledPanels: string[] } {
  const splitSet = new Set(splitKeys)
  const disabledSet = new Set(disabledPanels)
  const nextMerged: MergedPanelSpan[] = []

  for (const item of mergedPanels) {
    const anchorKey = `${item.col},${item.row}`
    if (!splitSet.has(anchorKey)) {
      nextMerged.push(item)
      continue
    }
    if (disabledSet.has(anchorKey)) {
      for (let r = item.row; r < item.row + item.rowSpan; r++) {
        for (let c = item.col; c < item.col + item.colSpan; c++) {
          disabledSet.add(`${c},${r}`)
        }
      }
    }
  }

  return { mergedPanels: nextMerged, disabledPanels: [...disabledSet] }
}

/** Count physical (merged-aware) and enabled panel totals within a grid. */
export function summarizePanelCounts(params: {
  columns: number
  rows: number
  disabledPanels: string[]
  mergedPanels?: MergedPanelSpan[]
}): { totalPanels: number; enabledPanels: number } {
  const { columns, rows, disabledPanels, mergedPanels = [] } = params
  const validMerged = normalizeMergedPanelsForGrid(mergedPanels, columns, rows)
  const absorbedKeys = new Set<string>()
  for (const m of validMerged) {
    for (let r = m.row; r < m.row + m.rowSpan; r += 1) {
      for (let c = m.col; c < m.col + m.colSpan; c += 1) {
        if (c !== m.col || r !== m.row) absorbedKeys.add(`${c},${r}`)
      }
    }
  }
  const totalPanels = Math.max(1, columns * rows - absorbedKeys.size)
  let disabledPhysicalCount = 0
  const seenDisabled = new Set<string>()
  for (const key of disabledPanels) {
    if (seenDisabled.has(key) || absorbedKeys.has(key)) continue
    seenDisabled.add(key)
    const [colStr, rowStr] = key.split(',')
    const col = Number(colStr)
    const row = Number(rowStr)
    if (Number.isInteger(col) && Number.isInteger(row) && col >= 0 && col < columns && row >= 0 && row < rows) {
      disabledPhysicalCount += 1
    }
  }
  return {
    totalPanels,
    enabledPanels: Math.max(0, totalPanels - disabledPhysicalCount),
  }
}
