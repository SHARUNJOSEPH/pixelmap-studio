import { describe, expect, it } from 'vitest'
import { buildPixelMapCanvasModel } from '../../src/features/pixel-map/pixel-map-canvas-model'

describe('buildPixelMapCanvasModel', () => {
  it('builds the 12 by 6 128-pixel cabinet map with sequential labels', () => {
    const result = buildPixelMapCanvasModel({ columns: 12, rows: 6, panelPixelWidth: 128, panelPixelHeight: 128, pattern: 'row-major' })
    expect(result.widthPixels).toBe(1536)
    expect(result.heightPixels).toBe(768)
    expect(result.panels[0]).toMatchObject({ key: '0,0', sequence: 1, enabled: true })
    expect(result.panels[71]).toMatchObject({ key: '11,5', sequence: 72, enabled: true })
  })

  it('keeps disabled cabinets visible and excludes them from numbering', () => {
    const result = buildPixelMapCanvasModel({ columns: 2, rows: 2, panelPixelWidth: 128, panelPixelHeight: 128, pattern: 'row-major', disabledPanels: ['1,0'] })
    expect(result.panels.find((panel) => panel.key === '1,0')).toMatchObject({ enabled: false, sequence: 0 })
    expect(result.panels.find((panel) => panel.key === '0,1')).toMatchObject({ enabled: true, sequence: 2 })
  })
})
