import type { ProjectScreen } from '../project/project-commands'
import type { SentPixelMapPayload } from '../../features/pixel-map/sent-screens-store'

export type StageTransformMode = 'select' | 'move' | 'rotate' | 'scale'
export type StageCoordinateSpace = 'world' | 'local'
export type StageAxisLock = 'free' | 'x' | 'y' | 'z'
export type StageCameraPreset = 'perspective' | 'front' | 'back' | 'right' | 'left' | 'top' | 'audience'
export type StageProjectionMode = 'perspective' | 'orthographic'
export type StageViewportLayout = 'single' | 'quad'
export type StageShadingMode = 'rendered' | 'solid' | 'wireframe'
export type StageSnapSettings = { enabled: boolean; moveStepM: number; rotateStepDeg: number; scaleStep: number }
export type StageEnvironmentSettings = {
  showGrid: boolean; gridSizeM: number;
  showStageDeck: boolean; deckWidthM: number; deckDepthM: number; deckHeightM: number;
  showCabinetSeams: boolean; screenEmissive: number; bgColor: string;
  showTrussRig: boolean; trussHeightM: number; showScaleFigure: boolean; ambientIntensity: number;
}
export type StageScreenObject = {
  id: string; sourceId?: string; label: string; columns: number; rows: number; widthM: number; heightM: number; depthM: number; disabledPanels: string[]; imageDataUrl?: string; position: [number, number, number]; rotationDeg: [number, number, number]; scale: [number, number, number]; uniformScale: boolean; visible: boolean; locked: boolean; curveDeg: number
}
export type StageTransform = Pick<StageScreenObject, 'position' | 'rotationDeg' | 'scale'>
export type StageHistory = { past: StageScreenObject[][]; present: StageScreenObject[]; future: StageScreenObject[][]; limit: number }
export type SentScreenRef = SentPixelMapPayload
export type StageAdjacentSide = 'left' | 'right' | 'top'

export const MIN_STAGE_SCALE = 0.05
export const DEFAULT_STAGE_SNAP: StageSnapSettings = { enabled: true, moveStepM: 0.1, rotateStepDeg: 5, scaleStep: 0.1 }
export const DEFAULT_STAGE_ENVIRONMENT: StageEnvironmentSettings = {
  showGrid: true, gridSizeM: 1,
  showStageDeck: true, deckWidthM: 12, deckDepthM: 8, deckHeightM: 0.4,
  showCabinetSeams: true, screenEmissive: 1, bgColor: '#101820',
  showTrussRig: true, trussHeightM: 6.5, showScaleFigure: true, ambientIntensity: 0.9,
}

const round = (value: number, step: number) => step > 0 ? Math.round(value / step) * step : value
const positive = (value: number) => Math.max(MIN_STAGE_SCALE, value)
function dimensions(item: SentScreenRef | ProjectScreen) {
  const isSent = 'columns' in item
  return {
    widthM: Math.max(0.01, ('widthM' in item && item.widthM) || (isSent ? item.columns : item.cabinetColumns) * (('cabinetWidthM' in item && item.cabinetWidthM) || 0.5)),
    heightM: Math.max(0.01, ('heightM' in item && item.heightM) || (isSent ? item.rows : item.cabinetRows) * (('cabinetHeightM' in item && item.cabinetHeightM) || 0.5)),
    columns: isSent ? item.columns : item.cabinetColumns, rows: isSent ? item.rows : item.cabinetRows,
  }
}
function makeObject(item: SentScreenRef | ProjectScreen, index: number, floorY = 0): StageScreenObject {
  const d = dimensions(item); const width = d.widthM; const height = d.heightM
  return { id: 'stage-' + item.id + '-' + index, sourceId: item.id, label: 'label' in item ? item.label : item.name, columns: d.columns, rows: d.rows, widthM: width, heightM: height, depthM: 0.12, disabledPanels: 'disabledPanels' in item ? [...item.disabledPanels] : [], imageDataUrl: 'dataUrl' in item ? item.dataUrl : undefined, position: [index * 2.5, floorY + height / 2, index * 0.35], rotationDeg: [0, 0, 0], scale: [1, 1, 1], uniformScale: true, visible: true, locked: false, curveDeg: 0 }
}
export function normalizeStageScreenObject(obj: StageScreenObject): StageScreenObject {
  return {
    ...obj,
    columns: Math.max(1, Math.round(obj.columns)),
    rows: Math.max(1, Math.round(obj.rows)),
    disabledPanels: Array.isArray(obj.disabledPanels) ? [...obj.disabledPanels] : [],
    position: [obj.position?.[0] ?? 0, obj.position?.[1] ?? 0, obj.position?.[2] ?? 0],
    rotationDeg: [obj.rotationDeg?.[0] ?? 0, obj.rotationDeg?.[1] ?? 0, obj.rotationDeg?.[2] ?? 0],
    scale: [obj.scale?.[0] ?? 1, obj.scale?.[1] ?? 1, obj.scale?.[2] ?? 1],
    uniformScale: obj.uniformScale ?? true,
    visible: obj.visible ?? true,
    locked: obj.locked ?? false,
    curveDeg: Number.isFinite(obj.curveDeg) ? Math.max(-90, Math.min(90, obj.curveDeg)) : 0,
  }
}
export function normalizeStageEnvironment(settings: Partial<StageEnvironmentSettings> | undefined): StageEnvironmentSettings {
  return { ...DEFAULT_STAGE_ENVIRONMENT, ...(settings ?? {}) }
}
export function createStageScreenFromSent(item: SentScreenRef, index: number, floorY = 0) { return makeObject(item, index, floorY) }
export function createStageScreenFromProjectScreen(screen: ProjectScreen, floorY = 0) { return makeObject(screen, 0, floorY) }
export function getEffectiveDimensionsM(obj: StageScreenObject) { return { widthM: obj.widthM * obj.scale[0], heightM: obj.heightM * obj.scale[1], depthM: obj.depthM * obj.scale[2] } }
export function getScreenBottomY(obj: StageScreenObject): number { return obj.position[1] - getEffectiveDimensionsM(obj).heightM / 2 }
export function setScreenBottomTrim(obj: StageScreenObject, trimBottomY: number, floorY = 0): StageScreenObject { const d = getEffectiveDimensionsM(obj); return { ...obj, position: [obj.position[0], floorY + Math.max(0, trimBottomY) + d.heightM / 2, obj.position[2]] } }
export function groundStageObjectToFloor(obj: StageScreenObject, floorY = 0): StageScreenObject { const d = getEffectiveDimensionsM(obj); return { ...obj, position: [obj.position[0], floorY + d.heightM / 2, obj.position[2]] } }
export function applyUniformScaleChange(prevScale: [number, number, number], axisIndex: 0 | 1 | 2, nextValue: number, uniformScale: boolean): [number, number, number] {
  const clamped = positive(nextValue)
  if (!uniformScale) return prevScale.map((value, index) => index === axisIndex ? clamped : positive(value)) as [number, number, number]
  const ratio = clamped / positive(prevScale[axisIndex])
  return prevScale.map((value) => positive(value * ratio)) as [number, number, number]
}
export function mirrorStageScreenX(obj: StageScreenObject): StageScreenObject {
  const swap = (label: string) => label.includes('Left') ? label.replace('Left', 'Right') : label.includes('Right') ? label.replace('Right', 'Left') : label
  return { ...obj, label: swap(obj.label), position: [-obj.position[0], obj.position[1], obj.position[2]], rotationDeg: [obj.rotationDeg[0], -obj.rotationDeg[1], -obj.rotationDeg[2]], curveDeg: -obj.curveDeg, disabledPanels: [...obj.disabledPanels] }
}
export function snapStageObjectAdjacent(target: StageScreenObject, reference: StageScreenObject, side: StageAdjacentSide, gapM = 0): StageScreenObject {
  const refDims = getEffectiveDimensionsM(reference); const targetDims = getEffectiveDimensionsM(target)
  if (side === 'top') return { ...target, position: [target.position[0], reference.position[1] + refDims.heightM / 2 + Math.max(0, gapM) + targetDims.heightM / 2, target.position[2]] }
  const direction = side === 'right' ? 1 : -1
  const x = reference.position[0] + direction * (refDims.widthM / 2 + Math.max(0, gapM) + targetDims.widthM / 2)
  return { ...target, position: [x, target.position[1], target.position[2]] }
}
export function computeCurveRadiusM(widthM: number, curveDeg: number): number | null {
  if (!Number.isFinite(curveDeg) || Math.abs(curveDeg) < 0.5) return null
  const clamped = Math.max(-90, Math.min(90, curveDeg))
  return Math.sign(clamped) * widthM / (Math.abs(clamped) * Math.PI / 180)
}
export function clampAndSnapTransform(next: StageTransform, snap: StageSnapSettings): StageTransform {
  const move = (v: number) => snap.enabled ? round(v, snap.moveStepM) : v
  const rotate = (v: number) => snap.enabled ? round(v, snap.rotateStepDeg) : v
  const scale = (v: number) => positive(snap.enabled ? round(v, snap.scaleStep) : v)
  return { position: next.position.map(move) as StageScreenObject['position'], rotationDeg: next.rotationDeg.map(rotate) as StageScreenObject['rotationDeg'], scale: next.scale.map(scale) as StageScreenObject['scale'] }
}
export function duplicateStageObject(obj: StageScreenObject, offsetM: [number, number, number] = [0.5, 0, 0.5]): StageScreenObject { return { ...obj, id: obj.id + '-copy-' + Math.random().toString(36).slice(2, 8), position: [obj.position[0] + offsetM[0], obj.position[1] + offsetM[1], obj.position[2] + offsetM[2]], disabledPanels: [...obj.disabledPanels] } }
export function syncStageObjectFromSent(obj: StageScreenObject, sent: SentScreenRef): StageScreenObject { const next = makeObject(sent, 0); return { ...obj, sourceId: sent.id, label: next.label, columns: next.columns, rows: next.rows, widthM: next.widthM, heightM: next.heightM, disabledPanels: [...sent.disabledPanels], imageDataUrl: sent.dataUrl } }
export function createStageHistory(objects: StageScreenObject[], limit = 50): StageHistory { return { past: [], present: structuredClone(objects), future: [], limit } }
export function pushStageHistory(history: StageHistory, objects: StageScreenObject[]): StageHistory { return { ...history, past: [...history.past, structuredClone(history.present)].slice(-history.limit), present: structuredClone(objects), future: [] } }
export function undoStageHistory(history: StageHistory): StageHistory { const previous = history.past.at(-1); return previous ? { ...history, past: history.past.slice(0, -1), present: structuredClone(previous), future: [structuredClone(history.present), ...history.future] } : history }
export function redoStageHistory(history: StageHistory): StageHistory { const next = history.future[0]; return next ? { ...history, past: [...history.past, structuredClone(history.present)].slice(-history.limit), present: structuredClone(next), future: history.future.slice(1) } : history }
