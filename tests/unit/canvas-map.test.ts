import { describe, expect, it } from 'vitest'
import { buildCanvasMap, toggleCanvasPanel } from '../../src/domain/layout/canvas-map'

describe('CanvasMap', () => {
  it('builds a panel map using the same topology as PixelMap', () => {
    const map = buildCanvasMap({ columns: 3, rows: 2, pattern: 'serpentine-row', disabledPanels: [] })
    expect(map.panels.map((panel) => panel.key + ':' + panel.sequence)).toEqual(['0,0:1', '1,0:2', '2,0:3', '2,1:4', '1,1:5', '0,1:6'])
    expect(map.activePanelCount).toBe(6)
  })
  it('toggles a panel without mutating the source list', () => {
    const source = ['1,0']
    expect(toggleCanvasPanel(source, '2,0')).toEqual(['1,0', '2,0'])
    expect(source).toEqual(['1,0'])
    expect(toggleCanvasPanel(source, '1,0')).toEqual([])
  })
})
