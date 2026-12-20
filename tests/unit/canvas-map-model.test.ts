import { describe, expect, it } from 'vitest'
import { createCanvasMapObject, moveCanvasMapObject, resetCanvasMapObjectSize, resizeCanvasMapObject, snapCanvasMapObjectPosition } from '../../src/features/canvas-map/canvas-map-model'

describe('CanvasMap object model', () => {
  it('creates a positioned screen object from a PixelMap layout', () => {
    expect(createCanvasMapObject({ id: 'wall-1', columns: 12, rows: 6, disabledPanels: ['2,1'] })).toMatchObject({ id: 'wall-1', columns: 12, rows: 6, x: 80, y: 80, disabledPanels: ['2,1'] })
  })
  it('clamps movement and resize to usable bounds and resets back to original size', () => {
    const object = createCanvasMapObject({ columns: 4, rows: 2, width: 768, height: 384 })
    expect(moveCanvasMapObject(object, -20, -4)).toMatchObject({ x: 0, y: 0 })
    const resized = resizeCanvasMapObject(object, 400, 200)
    expect(resized).toMatchObject({ width: 400, height: 200 })
    expect(resetCanvasMapObjectSize(resized)).toMatchObject({ width: 768, height: 384 })
    expect(resizeCanvasMapObject(object, 4, 8)).toMatchObject({ width: 32, height: 32 })
  })
  it('snaps dragged screens flush to sibling screen edges and canvas guides when magnet is active', () => {
    const main = createCanvasMapObject({ id: 'main', columns: 12, rows: 6, width: 1536, height: 768, x: 200, y: 300 })
    const wing = createCanvasMapObject({ id: 'wing', columns: 4, rows: 6, width: 512, height: 768, x: 1800, y: 300 })
    // Near main's right edge (200 + 1536 = 1736) and main's top edge (300)
    expect(snapCanvasMapObjectPosition({
      object: wing,
      x: 1750,
      y: 312,
      others: [main],
      canvasWidth: 3840,
      canvasHeight: 2160,
      threshold: 24,
    })).toEqual({ x: 1736, y: 300, guideX: 1736, guideY: 300 })

    // Near canvas origin (0, 0)
    expect(snapCanvasMapObjectPosition({
      object: wing,
      x: 12,
      y: 18,
      others: [main],
      canvasWidth: 3840,
      canvasHeight: 2160,
      threshold: 24,
    })).toEqual({ x: 0, y: 0, guideX: 0, guideY: 0 })
  })
})
