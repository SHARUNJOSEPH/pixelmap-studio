export type MaskPoint = {
  x: number
  y: number
}

export type MaskTool = 'draw-polygon' | 'draw-rect' | 'draw-circle' | 'select' | 'fill'

export type MaskPolygonShape = {
  id: string
  kind: 'polygon'
  points: MaskPoint[]
  closed: boolean
  filled: boolean
  fillColor?: string
}

export type MaskRectShape = {
  id: string
  kind: 'rect'
  x: number
  y: number
  width: number
  height: number
  filled: boolean
  fillColor?: string
}

export type MaskCircleShape = {
  id: string
  kind: 'circle'
  cx: number
  cy: number
  rx: number
  ry: number
  filled: boolean
  fillColor?: string
}

export type MaskShape = MaskPolygonShape | MaskRectShape | MaskCircleShape

export type ScreenMaskEntry = {
  id: string
  screenId: string
  screenLabel: string
  name: string
  sourceImageUrl?: string
  columns?: number
  rows?: number
  widthPx?: number
  heightPx?: number
  shapes: MaskShape[]
  maskColor: string
  invertMask: boolean
  maskedDataUrl: string
  thumbnailUrl?: string
  createdAt: number
  updatedAt: number
}

export type MaskEditorSession = {
  selectedScreenId: string
  activeMaskId: string | null
  maskName: string
  maskColor: string
  invertMask: boolean
  shapes: MaskShape[]
  draftPoints: MaskPoint[]
}

export type MaskSortBy = 'recent' | 'name' | 'screen'

export function makeMaskId(prefix = 'mask'): string {
  const suffix = globalThis.crypto?.randomUUID?.()?.slice(0, 8) ?? Math.random().toString(36).slice(2, 10)
  return `${prefix}-${suffix}`
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(1, value))
}

export function clampPoint(point: MaskPoint): MaskPoint {
  return { x: clamp01(point.x), y: clamp01(point.y) }
}

export function distanceNormalized(a: MaskPoint, b: MaskPoint): number {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return Math.hypot(dx, dy)
}

export function snapPointToGrid(
  raw: MaskPoint,
  options: { columns?: number; rows?: number; enabled: boolean },
): MaskPoint {
  const clamped = clampPoint(raw)
  if (!options.enabled) return clamped
  const cols = Math.max(1, options.columns ?? 12)
  const rows = Math.max(1, options.rows ?? 6)
  const thresholdX = Math.min(0.03, 0.35 / cols)
  const thresholdY = Math.min(0.03, 0.35 / rows)
  const nearestCol = Math.round(clamped.x * cols) / cols
  const nearestRow = Math.round(clamped.y * rows) / rows
  return {
    x: Math.abs(clamped.x - nearestCol) <= thresholdX ? clamp01(nearestCol) : clamped.x,
    y: Math.abs(clamped.y - nearestRow) <= thresholdY ? clamp01(nearestRow) : clamped.y,
  }
}

export function pointInPolygon(point: MaskPoint, polygon: MaskPoint[]): boolean {
  if (polygon.length < 3) return false
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x
    const yi = polygon[i].y
    const xj = polygon[j].x
    const yj = polygon[j].y
    const intersect = yi > point.y !== yj > point.y && point.x < ((xj - xi) * (point.y - yi)) / (yj - yi + 1e-12) + xi
    if (intersect) inside = !inside
  }
  return inside
}

export function pointInMaskShape(point: MaskPoint, shape: MaskShape): boolean {
  if (shape.kind === 'polygon') {
    return shape.closed && pointInPolygon(point, shape.points)
  }
  if (shape.kind === 'rect') {
    const minX = Math.min(shape.x, shape.x + shape.width)
    const maxX = Math.max(shape.x, shape.x + shape.width)
    const minY = Math.min(shape.y, shape.y + shape.height)
    const maxY = Math.max(shape.y, shape.y + shape.height)
    return point.x >= minX && point.x <= maxX && point.y >= minY && point.y <= maxY
  }
  const rx = Math.max(0.001, Math.abs(shape.rx))
  const ry = Math.max(0.001, Math.abs(shape.ry))
  const dx = (point.x - shape.cx) / rx
  const dy = (point.y - shape.cy) / ry
  return dx * dx + dy * dy <= 1
}

export function findTopmostShapeAtPoint(shapes: MaskShape[], point: MaskPoint): MaskShape | undefined {
  for (let i = shapes.length - 1; i >= 0; i -= 1) {
    if (pointInMaskShape(point, shapes[i])) return shapes[i]
  }
  return undefined
}

export function toggleFillOnShapeAtPoint(
  shapes: MaskShape[],
  point: MaskPoint,
  fillColor: string,
): { shapes: MaskShape[]; hitId?: string } {
  const hit = findTopmostShapeAtPoint(shapes, point)
  if (!hit) return { shapes }
  return {
    hitId: hit.id,
    shapes: shapes.map((shape) => {
      if (shape.id !== hit.id) return shape
      if (!shape.filled) return { ...shape, filled: true, fillColor }
      if (shape.fillColor && shape.fillColor.toLowerCase() !== fillColor.toLowerCase()) {
        return { ...shape, filled: true, fillColor }
      }
      return { ...shape, filled: false }
    }),
  }
}

export function getShapeVertices(shape: MaskShape): MaskPoint[] {
  if (shape.kind === 'polygon') return shape.points
  if (shape.kind === 'rect') {
    return [
      { x: shape.x, y: shape.y },
      { x: shape.x + shape.width, y: shape.y },
      { x: shape.x + shape.width, y: shape.y + shape.height },
      { x: shape.x, y: shape.y + shape.height },
    ]
  }
  return [
    { x: clamp01(shape.cx), y: clamp01(shape.cy - shape.ry) },
    { x: clamp01(shape.cx + shape.rx), y: clamp01(shape.cy) },
    { x: clamp01(shape.cx), y: clamp01(shape.cy + shape.ry) },
    { x: clamp01(shape.cx - shape.rx), y: clamp01(shape.cy) },
  ]
}

export function createStarterMaskShape(
  preset: 'trapezoid' | 'wing-left' | 'wing-right' | 'arch' | 'circle' | 'rect',
  fillColor = '#000000',
): MaskShape {
  if (preset === 'circle') {
    return { id: makeMaskId('shape'), kind: 'circle', cx: 0.5, cy: 0.5, rx: 0.45, ry: 0.45, filled: true, fillColor }
  }
  if (preset === 'rect') {
    return { id: makeMaskId('shape'), kind: 'rect', x: 0.1, y: 0.1, width: 0.8, height: 0.8, filled: true, fillColor }
  }
  if (preset === 'trapezoid') {
    return {
      id: makeMaskId('shape'),
      kind: 'polygon',
      closed: true,
      filled: true,
      fillColor,
      points: [
        { x: 0.15, y: 0 },
        { x: 0.85, y: 0 },
        { x: 1, y: 1 },
        { x: 0, y: 1 },
      ],
    }
  }
  if (preset === 'wing-left') {
    return {
      id: makeMaskId('shape'),
      kind: 'polygon',
      closed: true,
      filled: true,
      fillColor,
      points: [
        { x: 0.95, y: 0 },
        { x: 1, y: 1 },
        { x: 0, y: 1 },
      ],
    }
  }
  if (preset === 'wing-right') {
    return {
      id: makeMaskId('shape'),
      kind: 'polygon',
      closed: true,
      filled: true,
      fillColor,
      points: [
        { x: 0.05, y: 0 },
        { x: 1, y: 1 },
        { x: 0, y: 1 },
      ],
    }
  }
  return {
    id: makeMaskId('shape'),
    kind: 'polygon',
    closed: true,
    filled: true,
    fillColor,
    points: [
      { x: 0.05, y: 1 },
      { x: 0.05, y: 0.35 },
      { x: 0.5, y: 0.04 },
      { x: 0.95, y: 0.35 },
      { x: 0.95, y: 1 },
    ],
  }
}

export function findMasksForScreen(masks: ScreenMaskEntry[], screenId?: string): ScreenMaskEntry[] {
  if (!screenId) return []
  return masks.filter((mask) => mask.screenId === screenId)
}

export function filterAndSortScreenMasks(
  items: ScreenMaskEntry[],
  searchQuery: string,
  sortBy: MaskSortBy,
): ScreenMaskEntry[] {
  const q = searchQuery.trim().toLowerCase()
  const filtered = q
    ? items.filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          item.screenLabel.toLowerCase().includes(q),
      )
    : [...items]

  if (sortBy === 'name') {
    filtered.sort((a, b) => a.name.localeCompare(b.name))
  } else if (sortBy === 'screen') {
    filtered.sort((a, b) => a.screenLabel.localeCompare(b.screenLabel) || b.updatedAt - a.updatedAt)
  } else {
    filtered.sort((a, b) => b.updatedAt - a.updatedAt)
  }
  return filtered
}
