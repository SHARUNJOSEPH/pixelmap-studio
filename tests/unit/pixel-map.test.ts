import { describe, expect, it } from 'vitest'
import { generatePixelMap } from '../../src/domain/layout/pixel-map'

describe('pixel map topology', () => {
  it('numbers an enabled 12 by 6 wall in row-major order', () => {
    const map = generatePixelMap({ columns: 12, rows: 6, pattern: 'row-major', disabledPanels: [] })
    expect(map.panels).toHaveLength(72)
    expect(map.panels[0]).toMatchObject({ column: 0, row: 0, sequence: 1, enabled: true })
    expect(map.panels[11]).toMatchObject({ column: 11, row: 0, sequence: 12 })
    expect(map.panels[12]).toMatchObject({ column: 0, row: 1, sequence: 13 })
    expect(map.panels[71]).toMatchObject({ column: 11, row: 5, sequence: 72 })
  })

  it('supports serpentine rows and keeps disabled panels out of active chains', () => {
    const map = generatePixelMap({ columns: 4, rows: 2, pattern: 'serpentine-row', disabledPanels: ['1,0'] })
    expect(map.panels.map((panel) => panel.sequence)).toEqual([1, 0, 2, 3, 4, 5, 6, 7])
    expect(map.panels.find((panel) => panel.key === '1,0')?.enabled).toBe(false)
    expect(map.activePanelCount).toBe(7)
    expect(map.chains).toEqual([[1, 2, 3], [4, 5, 6, 7]])
  })

  it('returns an invalid result for non-positive dimensions', () => {
    expect(() => generatePixelMap({ columns: 0, rows: 2, pattern: 'row-major', disabledPanels: [] })).toThrow('dimensions')
  })
})

