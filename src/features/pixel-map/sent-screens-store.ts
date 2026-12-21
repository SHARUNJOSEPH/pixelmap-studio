import type { WiringEngineeringSnapshot } from '../../domain/documents/wiring-engineering-types'
import type { PixelMapSettings, ProjectScreen } from '../../domain/project/project-commands'
import type { CanvasMapObject } from '../canvas-map/canvas-map-model'
import type { DrawnLine, LengthUnit, PixelMapAppearance } from './pixel-map-appearance'

export type PixelMapSnapshot = {
  screen: ProjectScreen
  unit: LengthUnit
  appearance: PixelMapAppearance
  customTextSynced: boolean
  drawnLines: DrawnLine[]
  lineCounter: number
  settings: PixelMapSettings
  advDrawing?: {
    drawMode: boolean
    color: string
    width: number
    arrowStart: boolean
    arrowEnd: boolean
  }
  engineeringSummary?: WiringEngineeringSnapshot
}

export type SentPixelMapPayload = {
  id: string
  label: string
  columns: number
  rows: number
  widthPx: number
  heightPx: number
  widthM?: number
  heightM?: number
  cabinetWidthM?: number
  cabinetHeightM?: number
  cabinetPixelWidth?: number
  cabinetPixelHeight?: number
  unit?: LengthUnit
  disabledPanels: string[]
  dataUrl: string
  thumbnailUrl?: string
  createdAt?: number
  snapshot?: PixelMapSnapshot
}

export type SentScreensSortBy = 'recent' | 'name' | 'res'
export type SavedCanvasesSortBy = 'recent' | 'name' | 'screens'

const STORAGE_PREFIX = 'pixelMap.sentScreens.v1:'
const ADVANCED_STORAGE_PREFIX = 'pixelMap.advancedScreens.v1:'
const CANVAS_COMPOSITION_PREFIX = 'pixelMap.canvasComposition.v1:'
const SAVED_CANVASES_PREFIX = 'pixelMap.savedCanvases.v1:'

export type SavedCanvasComposition = {
  logicalWidth: number
  logicalHeight: number
  canvasBgColor: string
  magnetEnabled?: boolean
  canvasName?: string
  activeSavedCanvasId?: string | null
  selectedId?: string | null
  knownSentIds?: string[]
  objects: CanvasMapObject[]
}

export type SavedCanvasEntry = {
  id: string
  name: string
  logicalWidth: number
  logicalHeight: number
  canvasBgColor: string
  magnetEnabled: boolean
  objects: CanvasMapObject[]
  thumbnailUrl?: string
  createdAt: number
  updatedAt: number
}

function readScreensList(prefix: string, projectId?: string): SentPixelMapPayload[] {
  try {
    if (typeof localStorage === 'undefined') return []
    const raw = localStorage.getItem(prefix + (projectId || 'default'))
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed)
      ? parsed.filter((item): item is SentPixelMapPayload => Boolean(item && typeof item === 'object' && item.id && item.columns > 0 && item.rows > 0))
      : []
  } catch {
    return []
  }
}

function writeScreensList(prefix: string, projectId: string | undefined, items: SentPixelMapPayload[]): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(prefix + (projectId || 'default'), JSON.stringify(items))
  } catch {
    // Ignore storage quota errors so active session keeps working
  }
}

export function loadSentScreens(projectId?: string): SentPixelMapPayload[] {
  return readScreensList(STORAGE_PREFIX, projectId)
}

export function saveSentScreens(projectId: string | undefined, items: SentPixelMapPayload[]): void {
  writeScreensList(STORAGE_PREFIX, projectId, items)
}

export function loadAdvancedScreens(projectId?: string): SentPixelMapPayload[] {
  return readScreensList(ADVANCED_STORAGE_PREFIX, projectId)
}

export function saveAdvancedScreens(projectId: string | undefined, items: SentPixelMapPayload[]): void {
  writeScreensList(ADVANCED_STORAGE_PREFIX, projectId, items)
}

export function loadCanvasComposition(projectId?: string): SavedCanvasComposition | null {
  if (!projectId) return null
  try {
    if (typeof localStorage === 'undefined') return null
    const raw = localStorage.getItem(CANVAS_COMPOSITION_PREFIX + projectId)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<SavedCanvasComposition>
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.objects)) return null
    return {
      logicalWidth: typeof parsed.logicalWidth === 'number' && parsed.logicalWidth >= 100 ? parsed.logicalWidth : 3840,
      logicalHeight: typeof parsed.logicalHeight === 'number' && parsed.logicalHeight >= 100 ? parsed.logicalHeight : 2160,
      canvasBgColor: typeof parsed.canvasBgColor === 'string' && parsed.canvasBgColor ? parsed.canvasBgColor : '#243640',
      magnetEnabled: parsed.magnetEnabled !== undefined ? Boolean(parsed.magnetEnabled) : true,
      canvasName: typeof parsed.canvasName === 'string' ? parsed.canvasName : undefined,
      activeSavedCanvasId: typeof parsed.activeSavedCanvasId === 'string' || parsed.activeSavedCanvasId === null ? parsed.activeSavedCanvasId : undefined,
      selectedId: typeof parsed.selectedId === 'string' || parsed.selectedId === null ? parsed.selectedId : undefined,
      knownSentIds: Array.isArray(parsed.knownSentIds) ? parsed.knownSentIds.filter((id): id is string => typeof id === 'string') : undefined,
      objects: parsed.objects.filter((obj): obj is CanvasMapObject => Boolean(obj && typeof obj === 'object' && obj.id && obj.columns > 0 && obj.rows > 0)),
    }
  } catch {
    return null
  }
}

function stripRedundantObjectImages(objects: CanvasMapObject[]): CanvasMapObject[] {
  // Omit large imageDataUrl copies for objects backed by sentPixelMaps to preserve storage quota.
  return objects.map((obj) => (obj.sourceId ? { ...obj, imageDataUrl: undefined } : obj))
}

function normalizeCanvasEntry(candidate: unknown, index = 0): SavedCanvasEntry | null {
  if (!candidate || typeof candidate !== 'object') return null
  const record = candidate as Partial<SavedCanvasEntry>
  if (!Array.isArray(record.objects)) return null
  const id = typeof record.id === 'string' && record.id ? record.id : `canvas-${index}`
  const name = typeof record.name === 'string' && record.name.trim() ? record.name.trim() : `Saved canvas ${index + 1}`
  const now = Date.now()
  return {
    id,
    name,
    logicalWidth: typeof record.logicalWidth === 'number' && record.logicalWidth >= 100 ? record.logicalWidth : 3840,
    logicalHeight: typeof record.logicalHeight === 'number' && record.logicalHeight >= 100 ? record.logicalHeight : 2160,
    canvasBgColor: typeof record.canvasBgColor === 'string' && record.canvasBgColor ? record.canvasBgColor : '#243640',
    magnetEnabled: record.magnetEnabled !== undefined ? Boolean(record.magnetEnabled) : true,
    objects: record.objects.filter((obj): obj is CanvasMapObject => Boolean(obj && typeof obj === 'object' && obj.id && obj.columns > 0 && obj.rows > 0)),
    thumbnailUrl: typeof record.thumbnailUrl === 'string' ? record.thumbnailUrl : undefined,
    createdAt: typeof record.createdAt === 'number' && Number.isFinite(record.createdAt) ? record.createdAt : now,
    updatedAt: typeof record.updatedAt === 'number' && Number.isFinite(record.updatedAt) ? record.updatedAt : now,
  }
}

export function saveCanvasComposition(projectId: string | undefined, composition: SavedCanvasComposition): void {
  if (!projectId) return
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(
      CANVAS_COMPOSITION_PREFIX + projectId,
      JSON.stringify({ ...composition, objects: stripRedundantObjectImages(composition.objects) }),
    )
  } catch {
    // Ignore storage quota errors so active session keeps working
  }
}

export function clearCanvasComposition(projectId?: string): void {
  if (!projectId) return
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.removeItem(CANVAS_COMPOSITION_PREFIX + projectId)
  } catch {
    // Ignore storage errors
  }
}

export function loadSavedCanvases(projectId?: string): SavedCanvasEntry[] {
  try {
    if (typeof localStorage === 'undefined') return []
    const raw = localStorage.getItem(SAVED_CANVASES_PREFIX + (projectId || 'default'))
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.map((item, index) => normalizeCanvasEntry(item, index)).filter((item): item is SavedCanvasEntry => item !== null)
  } catch {
    return []
  }
}

export function saveSavedCanvases(projectId: string | undefined, items: SavedCanvasEntry[]): void {
  try {
    if (typeof localStorage === 'undefined') return
    const compact = items.map((entry) => ({
      ...entry,
      objects: stripRedundantObjectImages(entry.objects),
    }))
    localStorage.setItem(SAVED_CANVASES_PREFIX + (projectId || 'default'), JSON.stringify(compact))
  } catch {
    // Ignore storage quota errors so active session keeps working
  }
}

export function clearSavedCanvases(projectId?: string): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.removeItem(SAVED_CANVASES_PREFIX + (projectId || 'default'))
  } catch {
    // Ignore storage errors
  }
}

export function parseSavedCanvasesJson(raw: string): SavedCanvasEntry[] {
  const parsed = JSON.parse(raw)
  if (!Array.isArray(parsed)) throw new Error('Invalid saved canvases JSON format')
  return parsed.map((item, index) => normalizeCanvasEntry(item, index)).filter((item): item is SavedCanvasEntry => item !== null)
}

export function filterAndSortSavedCanvases(
  items: SavedCanvasEntry[],
  searchQuery: string,
  sortBy: SavedCanvasesSortBy,
): SavedCanvasEntry[] {
  const q = searchQuery.trim().toLowerCase()
  const filtered = q
    ? items.filter((entry) => {
        const name = (entry.name || '').toLowerCase()
        const res = `${entry.logicalWidth}x${entry.logicalHeight}`
        const screensText = entry.objects.map((o) => o.label.toLowerCase()).join(' ')
        return name.includes(q) || res.includes(q) || screensText.includes(q)
      })
    : [...items]

  if (sortBy === 'name') {
    filtered.sort((a, b) => (a.name || '').localeCompare(b.name || ''))
  } else if (sortBy === 'screens') {
    filtered.sort((a, b) => b.objects.length - a.objects.length || b.updatedAt - a.updatedAt)
  } else {
    filtered.sort((a, b) => (b.updatedAt ?? b.createdAt ?? 0) - (a.updatedAt ?? a.createdAt ?? 0))
  }
  return filtered
}

export function parseSentScreensJson(raw: string): SentPixelMapPayload[] {
  const parsed = JSON.parse(raw)
  if (!Array.isArray(parsed)) throw new Error('Invalid screens list JSON format')
  return parsed.flatMap((item, index) => {
    if (!item || typeof item !== 'object') return []
    const candidate = item as Record<string, unknown>
    if (Number(candidate.columns) > 0 && Number(candidate.rows) > 0) {
      return [candidate as unknown as SentPixelMapPayload]
    }

    const details = candidate.details && typeof candidate.details === 'object'
      ? candidate.details as Record<string, unknown>
      : undefined
    const legacyState = candidate.pixelMapState && typeof candidate.pixelMapState === 'object'
      ? candidate.pixelMapState as Record<string, unknown>
      : undefined
    const columns = Number(details?.panelsWidth)
    const rows = Number(details?.panelsHeight)
    const widthPx = Number(details?.resWidth ?? candidate.width)
    const heightPx = Number(details?.resHeight ?? candidate.height)
    if (!Number.isFinite(columns) || columns <= 0 || !Number.isFinite(rows) || rows <= 0 || !Number.isFinite(widthPx) || widthPx <= 0 || !Number.isFinite(heightPx) || heightPx <= 0) {
      return []
    }

    const rawRemoved = Array.isArray(legacyState?.removedPanels) ? legacyState.removedPanels : []
    // The old app serialized removedPanels as row,column; PixelMap Studio uses column,row.
    const disabledPanels = rawRemoved.flatMap((key): string[] => {
      if (typeof key !== 'string') return []
      const [legacyRow, legacyCol] = key.split(',').map(Number)
      if (!Number.isInteger(legacyRow) || !Number.isInteger(legacyCol) || legacyRow < 0 || legacyRow >= rows || legacyCol < 0 || legacyCol >= columns) return []
      return [legacyCol + ',' + legacyRow]
    })
    const cabinetPixelWidth = Math.max(1, Math.round(widthPx / columns))
    const cabinetPixelHeight = Math.max(1, Math.round(heightPx / rows))
    const id = candidate.id === undefined ? 'legacy-' + index : String(candidate.id)
    const label = typeof candidate.filename === 'string' && candidate.filename.trim() ? candidate.filename : 'Imported screen ' + (index + 1)
    const unit = details?.unit === 'cm' || details?.unit === 'mm' || details?.unit === 'feet' ? details.unit : 'meter'
    const dataUrl = typeof candidate.dataUrl === 'string' ? candidate.dataUrl : ''
    const thumbnailUrl = typeof candidate.thumbnailUrl === 'string' ? candidate.thumbnailUrl : undefined
    const createdAt = typeof candidate.id === 'number' ? candidate.id : undefined

    return [{
      id,
      label,
      columns,
      rows,
      widthPx,
      heightPx,
      widthM: Number(details?.actualWidth) || undefined,
      heightM: Number(details?.actualHeight) || undefined,
      cabinetWidthM: Number(legacyState?.panelWidth) || undefined,
      cabinetHeightM: Number(legacyState?.panelHeight) || undefined,
      cabinetPixelWidth,
      cabinetPixelHeight,
      unit,
      disabledPanels,
      dataUrl,
      thumbnailUrl,
      createdAt,
    } satisfies SentPixelMapPayload]
  })
}

export function filterAndSortSentScreens(
  items: SentPixelMapPayload[],
  searchQuery: string,
  sortBy: SentScreensSortBy,
): SentPixelMapPayload[] {
  const q = searchQuery.trim().toLowerCase()
  const filtered = q
    ? items.filter((item) => {
        const name = (item.label || '').toLowerCase()
        const res = `${item.widthPx}x${item.heightPx}`
        const panels = `${item.columns}x${item.rows}`
        return name.includes(q) || res.includes(q) || panels.includes(q)
      })
    : [...items]

  if (sortBy === 'name') {
    filtered.sort((a, b) => (a.label || '').localeCompare(b.label || ''))
  } else if (sortBy === 'res') {
    filtered.sort((a, b) => b.widthPx * b.heightPx - a.widthPx * a.heightPx)
  } else {
    filtered.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
  }
  return filtered
}
