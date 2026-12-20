import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearSavedStages, clearStageScene, filterAndSortSavedStages, loadSavedStages, loadStageScene, parseSavedStagesJson, saveSavedStages, saveStageScene, type SavedStageEntry, type SavedStageScene } from '../../src/features/stage/stage-store'

const object = { id: 'stage-1', sourceId: 'sent-1', label: 'Wall', columns: 2, rows: 1, widthM: 2, heightM: 1, depthM: 0.12, disabledPanels: [], imageDataUrl: 'data:image/png;base64,large', position: [0, 0.5, 0] as [number, number, number], rotationDeg: [0, 0, 0] as [number, number, number], scale: [1, 1, 1] as [number, number, number], uniformScale: true, visible: true, locked: false }
const scene = { objects: [object], selectedId: 'stage-1', cameraPreset: 'perspective', projection: 'perspective', viewportLayout: 'single', shadingMode: 'rendered', transformMode: 'select', coordinateSpace: 'world', axisLock: 'free', snapSettings: { enabled: true, moveStepM: 0.1, rotateStepDeg: 5, scaleStep: 0.1 }, environment: { showGrid: true, gridSizeM: 1, showStageDeck: true, deckWidthM: 12, deckDepthM: 8, deckHeightM: 0.4, showCabinetSeams: true, screenEmissive: 1, bgColor: '#101820' } } satisfies SavedStageScene

describe('stage store', () => {
  beforeEach(() => {
    const values = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
      clear: () => values.clear(),
    })
  })
  it('persists project scenes without redundant source images and rehydrates them', () => {
    saveStageScene('p1', scene)
    expect(JSON.parse(localStorage.getItem('pixelMap.stageScene.v1:p1')!).objects[0].imageDataUrl).toBeUndefined()
    expect(loadStageScene('p1', [{ id: 'sent-1', label: 'Wall', columns: 2, rows: 1, widthPx: 200, heightPx: 100, disabledPanels: [], dataUrl: 'fresh' }])!.objects[0].imageDataUrl).toBe('fresh')
    clearStageScene('p1')
    expect(loadStageScene('p1')).toBeNull()
  })
  it('backfills curve, environment, and snap defaults for legacy scenes', () => {
    localStorage.setItem('pixelMap.stageScene.v1:legacy', JSON.stringify({ objects: [{ ...object, curveDeg: undefined }], selectedId: null, cameraPreset: 'perspective', projection: 'perspective', viewportLayout: 'single', shadingMode: 'rendered', transformMode: 'select', coordinateSpace: 'world', axisLock: 'free' }))
    const loaded = loadStageScene('legacy')!
    expect(loaded.objects[0].curveDeg).toBe(0)
    expect(loaded.environment.showTrussRig).toBe(true)
    expect(loaded.environment.trussHeightM).toBe(6.5)
    expect(loaded.environment.showScaleFigure).toBe(true)
    expect(loaded.snapSettings.enabled).toBe(true)
    expect(loaded.snapSettings.moveStepM).toBe(0.1)
  })
  it('round-trips curve and rigging fields through saved stages', () => {
    const curved = { ...object, curveDeg: 20 }
    const entry: SavedStageEntry = { id: 'c', name: 'Curved', objects: [curved], environment: { ...scene.environment, showTrussRig: false }, cameraPreset: 'perspective', projection: 'perspective', createdAt: 1, updatedAt: 1 }
    saveSavedStages('p2', [entry])
    const loaded = loadSavedStages('p2')[0]
    expect(loaded.objects[0].curveDeg).toBe(20)
    expect(loaded.environment.showTrussRig).toBe(false)
    expect(loaded.environment.ambientIntensity).toBe(0.9)
  })
  it('saves, sorts, searches, parses, and clears saved stages', () => {
    const items: SavedStageEntry[] = [{ id: 'a', name: 'Front wall', objects: [object], environment: scene.environment, cameraPreset: 'front', projection: 'perspective', createdAt: 1, updatedAt: 1 }, { id: 'b', name: 'Side wall', objects: [], environment: scene.environment, cameraPreset: 'right', projection: 'orthographic', createdAt: 2, updatedAt: 3 }]
    saveSavedStages('p1', items)
    expect(loadSavedStages('p1')).toHaveLength(2)
    expect(filterAndSortSavedStages(items, 'side', 'name')[0].id).toBe('b')
    expect(parseSavedStagesJson(JSON.stringify(items))).toHaveLength(2)
    clearSavedStages('p1')
    expect(loadSavedStages('p1')).toEqual([])
  })
})
