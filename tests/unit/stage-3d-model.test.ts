import { describe, expect, it } from 'vitest'
import {
  applyUniformScaleChange,
  clampAndSnapTransform,
  computeCurveRadiusM,
  createStageHistory,
  createStageScreenFromProjectScreen,
  createStageScreenFromSent,
  duplicateStageObject,
  getScreenBottomY,
  groundStageObjectToFloor,
  mirrorStageScreenX,
  normalizeStageScreenObject,
  pushStageHistory,
  redoStageHistory,
  setScreenBottomTrim,
  snapStageObjectAdjacent,
  syncStageObjectFromSent,
  undoStageHistory,
  type StageScreenObject,
} from '../../src/domain/stage/stage-3d-model'

const sent = { id: 'sent-1', label: 'Wall', columns: 4, rows: 2, widthPx: 400, heightPx: 200, widthM: 8, heightM: 4, disabledPanels: ['1,0'], dataUrl: 'data:image/png;base64,x' }

describe('3D stage model', () => {
  it('uses physical sent dimensions and cabinet fallbacks', () => {
    const physical = createStageScreenFromSent(sent, 0)
    expect(physical.widthM).toBe(8)
    expect(physical.heightM).toBe(4)
    expect(physical.position).toEqual([0, 2, 0])
    expect(physical.curveDeg).toBe(0)
    const fallback = createStageScreenFromSent({ ...sent, widthM: undefined, heightM: undefined }, 1)
    expect(fallback.widthM).toBe(2)
    expect(fallback.heightM).toBe(1)
    expect(fallback.position[0]).toBe(2.5)
  })

  it('grounds an object at floor and raised deck height', () => {
    const object = createStageScreenFromProjectScreen({ id: 's', name: 'Screen', geometry: 'rectangular', widthM: 6, heightM: 3, pitchMm: 3.9, cabinetColumns: 12, cabinetRows: 6 }, 0)
    expect(groundStageObjectToFloor({ ...object, position: [0, 9, 0] }).position[1]).toBe(1.5)
    expect(groundStageObjectToFloor(object, 0.4).position[1]).toBe(1.9)
  })

  it('snaps transforms, duplicates, syncs, and maintains undo redo', () => {
    const object = createStageScreenFromSent(sent, 0)
    const next = clampAndSnapTransform({ position: [0.13, -0.2, 1.26], rotationDeg: [0, 17, 0], scale: [0.01, 1.04, 1.06] }, { enabled: true, moveStepM: 0.1, rotateStepDeg: 5, scaleStep: 0.1 })
    expect(next).toEqual({ position: [0.1, -0.2, 1.3], rotationDeg: [0, 15, 0], scale: [0.05, 1, 1.1] })
    const copy = duplicateStageObject(object, [1, 0, 2])
    expect(copy.id).not.toBe(object.id)
    expect(copy.position).toEqual([1, 2, 2])
    expect(syncStageObjectFromSent(object, { ...sent, label: 'Updated', widthM: 10 }).label).toBe('Updated')
    const first: StageScreenObject[] = [object]
    const second = [{ ...object, position: [1, 2, 0] as [number, number, number] }]
    const history = pushStageHistory(createStageHistory(first), second)
    expect(undoStageHistory(history).present[0].position).toEqual(first[0].position)
    expect(redoStageHistory(undoStageHistory(history)).present[0].position).toEqual(second[0].position)
  })
})

describe('pro stage helpers', () => {
  it('reads and sets bottom trim height above the deck', () => {
    const object = createStageScreenFromSent(sent, 0)
    expect(getScreenBottomY(object)).toBe(0)
    const raised = setScreenBottomTrim(object, 1.2)
    expect(getScreenBottomY(raised)).toBeCloseTo(1.2)
    expect(raised.position[1]).toBeCloseTo(3.2)
    const onDeck = setScreenBottomTrim(raised, 0.5, 0.4)
    expect(getScreenBottomY(onDeck)).toBeCloseTo(0.9)
    expect(onDeck.position[1]).toBeCloseTo(2.9)
  })

  it('applies uniform scale proportionally across axes', () => {
    expect(applyUniformScaleChange([1, 1, 1], 0, 2, true)).toEqual([2, 2, 2])
    expect(applyUniformScaleChange([1, 0.5, 2], 1, 1, true)).toEqual([2, 1, 4])
    expect(applyUniformScaleChange([1, 0.5, 2], 1, 1.5, false)).toEqual([1, 1.5, 2])
    expect(applyUniformScaleChange([1, 1, 1], 0, 0, true)).toEqual([0.05, 0.05, 0.05])
    expect(applyUniformScaleChange([0.05, 0.05, 0.05], 2, -3, true)).toEqual([0.05, 0.05, 0.05])
  })

  it('mirrors a wing across the stage centreline', () => {
    const object = { ...createStageScreenFromSent(sent, 0), label: 'Stage Left Wing', position: [3.5, 2, 1] as [number, number, number], rotationDeg: [0, 25, -5] as [number, number, number], curveDeg: 20 }
    const mirrored = mirrorStageScreenX(object)
    expect(mirrored.position[0]).toBe(-3.5)
    expect(mirrored.position[1]).toBe(2)
    expect(mirrored.rotationDeg).toEqual([0, -25, 5])
    expect(mirrored.curveDeg).toBe(-20)
    expect(mirrored.label).toContain('Right')
  })

  it('snaps objects edge to edge to an adjacent wall', () => {
    const reference = createStageScreenFromSent({ ...sent, widthM: 8, heightM: 4 }, 0)
    const target = createStageScreenFromSent({ ...sent, id: 'sent-2', widthM: 2, heightM: 3 }, 1)
    const right = snapStageObjectAdjacent(target, reference, 'right', 0.2)
    expect(right.position[0]).toBeCloseTo(5.2)
    const left = snapStageObjectAdjacent(target, reference, 'left')
    expect(left.position[0]).toBeCloseTo(-5)
    const above = snapStageObjectAdjacent(target, reference, 'top')
    expect(above.position[1]).toBeCloseTo(5.5)
    expect(above.position[0]).toBe(target.position[0])
  })

  it('computes a signed curve radius from arc length', () => {
    expect(computeCurveRadiusM(8, 0)).toBeNull()
    expect(computeCurveRadiusM(8, 30)).toBeCloseTo(8 / (30 * Math.PI / 180), 6)
    expect(computeCurveRadiusM(8, -30) as number).toBeLessThan(0)
  })

  it('normalizes legacy objects and environment settings', () => {
    const legacy = { id: 'legacy', label: 'Old wall', columns: 2, rows: 1, widthM: 1, heightM: 1, depthM: 0.1, disabledPanels: [], position: [0, 0.5, 0], rotationDeg: [0, 0, 0], scale: [1, 1, 1], uniformScale: true, visible: true, locked: false } as unknown as StageScreenObject
    const normalized = normalizeStageScreenObject(legacy)
    expect(normalized.curveDeg).toBe(0)
    expect(normalized.disabledPanels).toEqual([])
  })
})
