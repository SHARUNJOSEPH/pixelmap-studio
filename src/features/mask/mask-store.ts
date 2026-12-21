import type { MaskShape, ScreenMaskEntry } from '../../domain/mask/mask-model'
import type { SentPixelMapPayload } from '../pixel-map/sent-screens-store'

const SAVED_MASKS_PREFIX = 'pixelMap.savedMasks.v1:'
const MASK_SESSION_PREFIX = 'pixelMap.maskSession.v1:'

export type SavedMaskSessionState = {
  selectedScreenId: string
  activeMaskId: string | null
  maskName: string
  maskColor: string
  invertMask: boolean
  shapes: MaskShape[]
  snapToGrid: boolean
  maskOpacity: number
}

function normalizeShape(raw: unknown, idx: number): MaskShape | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Partial<MaskShape> & Record<string, unknown>
  const id = typeof r.id === 'string' && r.id ? r.id : `shape-${idx}`
  const filled = r.filled !== undefined ? Boolean(r.filled) : true
  const fillColor = typeof r.fillColor === 'string' ? r.fillColor : undefined
  if (r.kind === 'polygon' && Array.isArray(r.points)) {
    const points = r.points
      .filter((pt): pt is { x: number; y: number } => Boolean(pt && typeof pt === 'object' && typeof (pt as { x?: unknown }).x === 'number' && typeof (pt as { y?: unknown }).y === 'number'))
      .map((pt) => ({ x: pt.x, y: pt.y }))
    if (points.length === 0) return null
    return { id, kind: 'polygon', points, closed: r.closed !== false, filled, fillColor }
  }
  if (r.kind === 'rect' && typeof r.x === 'number' && typeof r.y === 'number' && typeof r.width === 'number' && typeof r.height === 'number') {
    return { id, kind: 'rect', x: r.x, y: r.y, width: r.width, height: r.height, filled, fillColor }
  }
  if (r.kind === 'circle' && typeof r.cx === 'number' && typeof r.cy === 'number' && typeof r.rx === 'number' && typeof r.ry === 'number') {
    return { id, kind: 'circle', cx: r.cx, cy: r.cy, rx: r.rx, ry: r.ry, filled, fillColor }
  }
  return null
}

function normalizeMaskEntry(raw: unknown, idx: number): ScreenMaskEntry | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Partial<ScreenMaskEntry>
  if (typeof item.screenId !== 'string' || !item.screenId) return null
  const shapes = Array.isArray(item.shapes)
    ? item.shapes.map((s, sIdx) => normalizeShape(s, sIdx)).filter((s): s is MaskShape => s !== null)
    : []
  const now = Date.now()
  return {
    id: typeof item.id === 'string' && item.id ? item.id : `mask-${idx}`,
    screenId: item.screenId,
    screenLabel: typeof item.screenLabel === 'string' ? item.screenLabel : 'Screen',
    name: typeof item.name === 'string' && item.name.trim() ? item.name.trim() : `Mask ${idx + 1}`,
    sourceImageUrl: typeof item.sourceImageUrl === 'string' ? item.sourceImageUrl : undefined,
    columns: typeof item.columns === 'number' ? item.columns : undefined,
    rows: typeof item.rows === 'number' ? item.rows : undefined,
    widthPx: typeof item.widthPx === 'number' ? item.widthPx : undefined,
    heightPx: typeof item.heightPx === 'number' ? item.heightPx : undefined,
    shapes,
    maskColor: typeof item.maskColor === 'string' && item.maskColor ? item.maskColor : '#000000',
    invertMask: Boolean(item.invertMask),
    maskedDataUrl: typeof item.maskedDataUrl === 'string' ? item.maskedDataUrl : '',
    thumbnailUrl: typeof item.thumbnailUrl === 'string' ? item.thumbnailUrl : undefined,
    createdAt: typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) ? item.createdAt : now,
    updatedAt: typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) ? item.updatedAt : now,
  }
}

export function loadSavedMasks(projectId?: string, sentPixelMaps: SentPixelMapPayload[] = []): ScreenMaskEntry[] {
  try {
    if (typeof localStorage === 'undefined') return []
    const raw = localStorage.getItem(SAVED_MASKS_PREFIX + (projectId || 'default'))
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const byId = new Map(sentPixelMaps.map((item) => [item.id, item]))
    return parsed
      .map((item, idx) => normalizeMaskEntry(item, idx))
      .filter((item): item is ScreenMaskEntry => item !== null)
      .map((entry) => {
        const sent = byId.get(entry.screenId)
        return sent && !entry.sourceImageUrl ? { ...entry, sourceImageUrl: sent.dataUrl } : entry
      })
  } catch {
    return []
  }
}

export function saveSavedMasks(projectId: string | undefined, items: ScreenMaskEntry[]): void {
  try {
    if (typeof localStorage === 'undefined') return
    const compact = items.map((entry) => ({
      ...entry,
      sourceImageUrl: entry.screenId.startsWith('upload:') ? entry.sourceImageUrl : undefined,
    }))
    localStorage.setItem(SAVED_MASKS_PREFIX + (projectId || 'default'), JSON.stringify(compact))
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSavedMasks(projectId?: string): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.removeItem(SAVED_MASKS_PREFIX + (projectId || 'default'))
  } catch {
    // Ignore storage errors
  }
}

export function loadMaskSession(projectId?: string): SavedMaskSessionState | null {
  if (!projectId) return null
  try {
    if (typeof localStorage === 'undefined') return null
    const raw = localStorage.getItem(MASK_SESSION_PREFIX + projectId)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<SavedMaskSessionState>
    if (!parsed || typeof parsed !== 'object') return null
    const shapes = Array.isArray(parsed.shapes)
      ? parsed.shapes.map((s, idx) => normalizeShape(s, idx)).filter((s): s is MaskShape => s !== null)
      : []
    return {
      selectedScreenId: typeof parsed.selectedScreenId === 'string' ? parsed.selectedScreenId : '',
      activeMaskId: typeof parsed.activeMaskId === 'string' || parsed.activeMaskId === null ? parsed.activeMaskId : null,
      maskName: typeof parsed.maskName === 'string' ? parsed.maskName : '',
      maskColor: typeof parsed.maskColor === 'string' && parsed.maskColor ? parsed.maskColor : '#000000',
      invertMask: Boolean(parsed.invertMask),
      shapes,
      snapToGrid: parsed.snapToGrid !== false,
      maskOpacity: typeof parsed.maskOpacity === 'number' ? Math.max(0.15, Math.min(1, parsed.maskOpacity)) : 1,
    }
  } catch {
    return null
  }
}

export function saveMaskSession(projectId: string | undefined, session: SavedMaskSessionState): void {
  if (!projectId) return
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(MASK_SESSION_PREFIX + projectId, JSON.stringify(session))
  } catch {
    // Ignore storage errors
  }
}

export function clearMaskSession(projectId?: string): void {
  if (!projectId) return
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.removeItem(MASK_SESSION_PREFIX + projectId)
  } catch {
    // Ignore storage errors
  }
}

export function parseSavedMasksJson(raw: string): ScreenMaskEntry[] {
  const parsed = JSON.parse(raw)
  if (!Array.isArray(parsed)) throw new Error('Invalid saved masks JSON format')
  return parsed.map((item, idx) => normalizeMaskEntry(item, idx)).filter((item): item is ScreenMaskEntry => item !== null)
}
