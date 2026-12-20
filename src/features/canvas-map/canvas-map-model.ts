export type CanvasMapObject = {
  id: string
  sourceId?: string
  label: string
  x: number
  y: number
  width: number
  height: number
  originalWidth?: number
  originalHeight?: number
  rotation: number
  columns: number
  rows: number
  disabledPanels: string[]
  imageDataUrl?: string
}

export function createCanvasMapObject(input: { id?: string; sourceId?: string; label?: string; columns: number; rows: number; width?: number; height?: number; x?: number; y?: number; disabledPanels?: string[]; imageDataUrl?: string }): CanvasMapObject {
  const columns = Math.max(1, Math.floor(input.columns))
  const rows = Math.max(1, Math.floor(input.rows))
  const width = Math.max(1, input.width ?? columns * 128)
  const height = Math.max(1, input.height ?? rows * 128)
  return {
    id: input.id ?? 'screen-' + Date.now(),
    ...(input.sourceId ? { sourceId: input.sourceId } : {}),
    label: input.label ?? 'LED screen',
    x: input.x ?? 80,
    y: input.y ?? 80,
    width,
    height,
    originalWidth: width,
    originalHeight: height,
    rotation: 0,
    columns,
    rows,
    disabledPanels: [...(input.disabledPanels ?? [])],
    ...(input.imageDataUrl ? { imageDataUrl: input.imageDataUrl } : {}),
  }
}

export function moveCanvasMapObject(object: CanvasMapObject, x: number, y: number): CanvasMapObject { return { ...object, x: Math.max(0, x), y: Math.max(0, y) } }
export function resizeCanvasMapObject(object: CanvasMapObject, width: number, height: number): CanvasMapObject { return { ...object, width: Math.max(32, width), height: Math.max(32, height) } }
export function resetCanvasMapObjectSize(object: CanvasMapObject): CanvasMapObject {
  return {
    ...object,
    width: Math.max(32, object.originalWidth ?? object.columns * 128),
    height: Math.max(32, object.originalHeight ?? object.rows * 128),
  }
}

type SnapCandidate = { pos: number; guide: number }

function findClosestSnap(rawPos: number, candidates: SnapCandidate[], threshold: number): { pos: number; guide?: number } {
  let bestDist = threshold + 1
  let bestPos = rawPos
  let bestGuide: number | undefined
  for (const candidate of candidates) {
    if (candidate.pos < 0) continue
    const dist = Math.abs(candidate.pos - rawPos)
    if (dist <= threshold && dist < bestDist) {
      bestDist = dist
      bestPos = Math.round(candidate.pos)
      bestGuide = candidate.guide
    }
  }
  return { pos: bestPos, guide: bestGuide }
}

/** Snap a dragged screen to nearby canvas edges/centers and sibling screen edges/centers. */
export function snapCanvasMapObjectPosition(params: {
  object: Pick<CanvasMapObject, 'width' | 'height'>
  x: number
  y: number
  others: Array<Pick<CanvasMapObject, 'x' | 'y' | 'width' | 'height'>>
  canvasWidth: number
  canvasHeight: number
  threshold?: number
}): { x: number; y: number; guideX?: number; guideY?: number } {
  const { object, x, y, others, canvasWidth, canvasHeight, threshold = 24 } = params
  const clampedX = Math.max(0, x)
  const clampedY = Math.max(0, y)

  const xCandidates: SnapCandidate[] = [
    { pos: 0, guide: 0 },
    { pos: (canvasWidth - object.width) / 2, guide: canvasWidth / 2 },
    { pos: canvasWidth - object.width, guide: canvasWidth },
  ]
  const yCandidates: SnapCandidate[] = [
    { pos: 0, guide: 0 },
    { pos: (canvasHeight - object.height) / 2, guide: canvasHeight / 2 },
    { pos: canvasHeight - object.height, guide: canvasHeight },
  ]

  for (const other of others) {
    xCandidates.push(
      { pos: other.x + other.width, guide: other.x + other.width },
      { pos: other.x - object.width, guide: other.x },
      { pos: other.x, guide: other.x },
      { pos: other.x + other.width - object.width, guide: other.x + other.width },
      { pos: other.x + other.width / 2 - object.width / 2, guide: other.x + other.width / 2 },
    )
    yCandidates.push(
      { pos: other.y + other.height, guide: other.y + other.height },
      { pos: other.y - object.height, guide: other.y },
      { pos: other.y, guide: other.y },
      { pos: other.y + other.height - object.height, guide: other.y + other.height },
      { pos: other.y + other.height / 2 - object.height / 2, guide: other.y + other.height / 2 },
    )
  }

  const snapX = findClosestSnap(clampedX, xCandidates, threshold)
  const snapY = findClosestSnap(clampedY, yCandidates, threshold)
  return {
    x: snapX.pos,
    y: snapY.pos,
    ...(snapX.guide !== undefined ? { guideX: snapX.guide } : {}),
    ...(snapY.guide !== undefined ? { guideY: snapY.guide } : {}),
  }
}
