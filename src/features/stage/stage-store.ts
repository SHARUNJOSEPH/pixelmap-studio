import type { SentPixelMapPayload } from '../pixel-map/sent-screens-store'
import { DEFAULT_STAGE_ENVIRONMENT, DEFAULT_STAGE_SNAP, normalizeStageEnvironment, normalizeStageScreenObject, type StageAxisLock, type StageCameraPreset, type StageCoordinateSpace, type StageEnvironmentSettings, type StageProjectionMode, type StageScreenObject, type StageShadingMode, type StageSnapSettings, type StageTransformMode, type StageViewportLayout } from '../../domain/stage/stage-3d-model'

export type SavedStageScene = { objects: StageScreenObject[]; selectedId: string | null; stageName?: string; activeSavedStageId?: string | null; knownSentIds?: string[]; cameraPreset: StageCameraPreset; projection: StageProjectionMode; viewportLayout: StageViewportLayout; shadingMode: StageShadingMode; transformMode: StageTransformMode; coordinateSpace: StageCoordinateSpace; axisLock: StageAxisLock; snapSettings: StageSnapSettings; environment: StageEnvironmentSettings }
export type SavedStageEntry = { id: string; name: string; objects: StageScreenObject[]; environment: StageEnvironmentSettings; cameraPreset: StageCameraPreset; projection: StageProjectionMode; thumbnailUrl?: string; createdAt: number; updatedAt: number }
export type SavedStagesSortBy = 'recent' | 'name' | 'screens'
const sceneKey = (id?: string) => 'pixelMap.stageScene.v1:' + (id || 'default')
const listKey = (id?: string) => 'pixelMap.savedStages.v1:' + (id || 'default')
const compactObjects = (objects: StageScreenObject[]) => objects.map((obj) => obj.sourceId ? { ...obj, imageDataUrl: undefined } : obj)
function read<T>(key: string, fallback: T): T { try { const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(key); return raw ? JSON.parse(raw) as T : fallback } catch { return fallback } }
export function saveStageScene(projectId: string | undefined, scene: SavedStageScene) { if (!projectId || typeof localStorage === 'undefined') return; try { localStorage.setItem(sceneKey(projectId), JSON.stringify({ ...scene, objects: compactObjects(scene.objects) })) } catch { /* keep session usable */ } }
export function loadStageScene(projectId?: string, sentPixelMaps: SentPixelMapPayload[] = []): SavedStageScene | null {
  if (!projectId || typeof localStorage === 'undefined') return null
  const scene = read<Partial<SavedStageScene> | null>(sceneKey(projectId), null); if (!scene || !Array.isArray(scene.objects)) return null
  const byId = new Map(sentPixelMaps.map((item) => [item.id, item]));
  const objects = scene.objects.map((raw) => {
    const obj = normalizeStageScreenObject(raw)
    const sent = obj.sourceId ? byId.get(obj.sourceId) : undefined
    return sent ? { ...obj, label: sent.label, columns: sent.columns, rows: sent.rows, widthM: sent.widthM ?? sent.columns * (sent.cabinetWidthM ?? 0.5), heightM: sent.heightM ?? sent.rows * (sent.cabinetHeightM ?? 0.5), disabledPanels: [...sent.disabledPanels], imageDataUrl: sent.dataUrl } : obj
  })
  return {
    ...scene,
    objects,
    selectedId: scene.selectedId ?? null,
    cameraPreset: scene.cameraPreset ?? 'perspective',
    projection: scene.projection ?? 'perspective',
    viewportLayout: scene.viewportLayout ?? 'single',
    shadingMode: scene.shadingMode ?? 'rendered',
    transformMode: scene.transformMode ?? 'select',
    coordinateSpace: scene.coordinateSpace ?? 'world',
    axisLock: scene.axisLock ?? 'free',
    snapSettings: { ...DEFAULT_STAGE_SNAP, ...(scene.snapSettings ?? {}) },
    environment: normalizeStageEnvironment(scene.environment),
  } as SavedStageScene
}
export function clearStageScene(projectId?: string) { if (projectId && typeof localStorage !== 'undefined') localStorage.removeItem(sceneKey(projectId)) }
function normalizeEntry(value: unknown, index: number): SavedStageEntry | null {
  if (!value || typeof value !== 'object') return null
  const entry = value as Partial<SavedStageEntry>
  if (!Array.isArray(entry.objects)) return null
  const now = Date.now()
  return {
    id: typeof entry.id === 'string' && entry.id ? entry.id : 'stage-' + index,
    name: typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : 'Saved stage ' + (index + 1),
    objects: (entry.objects as StageScreenObject[]).map(normalizeStageScreenObject),
    environment: normalizeStageEnvironment(entry.environment),
    cameraPreset: entry.cameraPreset ?? 'perspective',
    projection: entry.projection ?? 'perspective',
    thumbnailUrl: typeof entry.thumbnailUrl === 'string' ? entry.thumbnailUrl : undefined,
    createdAt: typeof entry.createdAt === 'number' ? entry.createdAt : now,
    updatedAt: typeof entry.updatedAt === 'number' ? entry.updatedAt : now,
  }
}
export function loadSavedStages(projectId?: string) { return read<unknown[]>(listKey(projectId), []).map(normalizeEntry).filter((x): x is SavedStageEntry => Boolean(x)) }
export function saveSavedStages(projectId: string | undefined, items: SavedStageEntry[]) { if (!projectId || typeof localStorage === 'undefined') return; try { localStorage.setItem(listKey(projectId), JSON.stringify(items.map((item) => ({ ...item, objects: compactObjects(item.objects) })))) } catch { /* keep session usable */ } }
export function clearSavedStages(projectId?: string) { if (projectId && typeof localStorage !== 'undefined') localStorage.removeItem(listKey(projectId)) }
export function parseSavedStagesJson(raw: string) { const parsed = JSON.parse(raw); if (!Array.isArray(parsed)) throw new Error('Invalid saved stages JSON format'); return parsed.map(normalizeEntry).filter((x): x is SavedStageEntry => Boolean(x)) }
export function filterAndSortSavedStages(items: SavedStageEntry[], query: string, sortBy: SavedStagesSortBy) { const q = query.trim().toLowerCase(); const filtered = q ? items.filter((item) => item.name.toLowerCase().includes(q) || item.objects.some((obj) => obj.label.toLowerCase().includes(q))) : [...items]; if (sortBy === 'name') filtered.sort((a, b) => a.name.localeCompare(b.name)); else if (sortBy === 'screens') filtered.sort((a, b) => b.objects.length - a.objects.length || b.updatedAt - a.updatedAt); else filtered.sort((a, b) => b.updatedAt - a.updatedAt); return filtered }
export const stageDefaultEnvironment = DEFAULT_STAGE_ENVIRONMENT
export const stageDefaultSnap = DEFAULT_STAGE_SNAP
