import { describe, expect, it } from 'vitest'
import { buildPixelMapCanvasModel } from '../../src/features/pixel-map/pixel-map-canvas-model'
import {
  applyMergePairs,
  applySplitTiles,
  getTileSelectionActions,
  resolveTileAt,
} from '../../src/features/pixel-map/tile-layout'

describe('tile merge and split layout', () => {
  it('detects 0.5x1 vertical and 1x0.5 horizontal merge options for 0.5x0.5 tiles', () => {
    const vertical = getTileSelectionActions(['0,0', '0,1'], 4, 2, [])
    expect(vertical.verticalPairs).toEqual([['0,0', '0,1']])
    expect(vertical.horizontalPairs).toEqual([])
    expect(vertical.splitKeys).toEqual([])

    const horizontal = getTileSelectionActions(['1,0', '2,0'], 4, 2, [])
    expect(horizontal.horizontalPairs).toEqual([['1,0', '2,0']])
    expect(horizontal.verticalPairs).toEqual([])
    expect(horizontal.splitKeys).toEqual([])
  })

  it('offers both merge directions when a single 0.5x0.5 tile is selected', () => {
    const actions = getTileSelectionActions(['0,0'], 4, 2, [])
    expect(actions.verticalPairs).toEqual([['0,0', '0,1']])
    expect(actions.horizontalPairs).toEqual([['0,0', '1,0']])
  })

  it('merges into 0.5x1 or 1x0.5, resolves either cell to the merged tile, and splits back to 0.5x0.5', () => {
    const mergedV = applyMergePairs([['0,0', '0,1']], 'vertical', [], [])
    expect(mergedV.mergedPanels).toEqual([{ col: 0, row: 0, colSpan: 1, rowSpan: 2 }])

    const mergedVH = applyMergePairs([['1,0', '2,0']], 'horizontal', mergedV.mergedPanels, mergedV.disabledPanels)
    expect(mergedVH.mergedPanels).toHaveLength(2)

    expect(resolveTileAt(0, 1, mergedVH.mergedPanels)).toMatchObject({ key: '0,0', colSpan: 1, rowSpan: 2, isMerged: true })
    expect(resolveTileAt(2, 0, mergedVH.mergedPanels)).toMatchObject({ key: '1,0', colSpan: 2, rowSpan: 1, isMerged: true })

    const model = buildPixelMapCanvasModel({
      columns: 4,
      rows: 2,
      panelPixelWidth: 128,
      panelPixelHeight: 128,
      pattern: 'row-major',
      mergedPanels: mergedVH.mergedPanels,
    })
    expect(model.panels).toHaveLength(6)
    expect(model.panels.find((p) => p.key === '0,0')).toMatchObject({ colSpan: 1, rowSpan: 2, sequence: 1 })
    expect(model.panels.find((p) => p.key === '1,0')).toMatchObject({ colSpan: 2, rowSpan: 1, sequence: 2 })
    expect(model.panels.find((p) => p.key === '0,1')).toBeUndefined()
    expect(model.panels.find((p) => p.key === '2,0')).toBeUndefined()

    const splitActions = getTileSelectionActions(['2,0'], 4, 2, mergedVH.mergedPanels)
    expect(splitActions.splitKeys).toEqual(['1,0'])

    const afterSplit = applySplitTiles(['1,0'], mergedVH.mergedPanels, ['1,0'])
    expect(afterSplit.mergedPanels).toEqual([{ col: 0, row: 0, colSpan: 1, rowSpan: 2 }])
    expect(afterSplit.disabledPanels).toEqual(['1,0', '2,0'])
  })
})
