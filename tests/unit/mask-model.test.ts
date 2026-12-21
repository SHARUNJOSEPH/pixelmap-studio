import { describe, expect, it } from 'vitest'
import {
  createStarterMaskShape,
  findTopmostShapeAtPoint,
  pointInMaskShape,
  pointInPolygon,
  snapPointToGrid,
  toggleFillOnShapeAtPoint,
} from '../../src/domain/mask/mask-model'
import { buildInverseOverlaySvgPath, buildShapeSvgPath, renderMaskedScreenToDataUrl } from '../../src/features/mask/mask-renderer'
import { loadSavedMasks, saveSavedMasks } from '../../src/features/mask/mask-store'

describe('mask domain model, renderer, and store', () => {
  it('supports polygon point-in-shape hit testing and color fill toggling', () => {
    const tri = createStarterMaskShape('trapezoid', '#000000')
    expect(pointInPolygon({ x: 0.5, y: 0.5 }, [
      { x: 0.15, y: 0 },
      { x: 0.85, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ])).toBe(true)
    expect(pointInMaskShape({ x: 0.02, y: 0.05 }, tri)).toBe(false)

    // Click inside shape -> toggles fill off or updates fill color
    const recolored = toggleFillOnShapeAtPoint([tri], { x: 0.5, y: 0.5 }, '#ff0000')
    expect(recolored.hitId).toBe(tri.id)
    expect(recolored.shapes[0].filled).toBe(true)
    expect(recolored.shapes[0].fillColor).toBe('#ff0000')

    const unfilled = toggleFillOnShapeAtPoint(recolored.shapes, { x: 0.5, y: 0.5 }, '#ff0000')
    expect(unfilled.shapes[0].filled).toBe(false)
  })

  it('snaps normalized points to cabinet grid intersections and builds even-odd inverse SVG paths', () => {
    const snapped = snapPointToGrid({ x: 0.254, y: 0.496 }, { columns: 4, rows: 2, enabled: true })
    expect(snapped.x).toBeCloseTo(0.25, 3)
    expect(snapped.y).toBeCloseTo(0.5, 3)

    const rect = createStarterMaskShape('rect', '#000000')
    const circle = createStarterMaskShape('circle', '#000000')
    expect(buildShapeSvgPath(rect, 1000, 500)).toContain('M 100.00 50.00')
    expect(buildInverseOverlaySvgPath([rect, circle], 1000, 500)).toContain('M 0 0 H 1000 V 500 H 0 Z')
    expect(findTopmostShapeAtPoint([rect, circle], { x: 0.5, y: 0.5 })?.id).toBe(circle.id)
  })

  it('renders a masked output URL safely without Canvas2D and persists masks per project', async () => {
    const rect = createStarterMaskShape('rect', '#112233')
    const output = await renderMaskedScreenToDataUrl({
      columns: 12,
      rows: 6,
      widthPx: 1200,
      heightPx: 600,
      shapes: [rect],
      maskColor: '#000000',
      invertMask: true,
    })
    expect(output).toContain('data:image/')

    if (typeof localStorage !== 'undefined') {
      saveSavedMasks('proj-mask-1', [
        {
          id: 'm1',
          screenId: 'scr-1',
          screenLabel: 'Main Wall',
          name: 'Center Cutout',
          shapes: [rect],
          maskColor: '#000000',
          invertMask: false,
          maskedDataUrl: output,
          createdAt: 10,
          updatedAt: 20,
        },
      ])
      const loaded = loadSavedMasks('proj-mask-1')
      expect(loaded).toHaveLength(1)
      expect(loaded[0].name).toBe('Center Cutout')
      localStorage.clear()
    }
  })
})
