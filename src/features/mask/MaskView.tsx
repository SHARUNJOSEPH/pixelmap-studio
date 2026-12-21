import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ProjectScreen } from '../../domain/project/project-commands'
import {
  clamp01,
  clampPoint,
  createStarterMaskShape,
  distanceNormalized,
  findTopmostShapeAtPoint,
  getShapeVertices,
  makeMaskId,
  snapPointToGrid,
  toggleFillOnShapeAtPoint,
  type MaskPoint,
  type MaskShape,
  type MaskTool,
  type ScreenMaskEntry,
} from '../../domain/mask/mask-model'
import type { SentPixelMapPayload } from '../pixel-map/sent-screens-store'
import { readImageFileAsDataUrl } from '../documents/document-asset-helpers'
import { buildInverseOverlaySvgPath, buildShapeSvgPath, renderMaskedScreenToDataUrl } from './mask-renderer'
import { loadMaskSession, loadSavedMasks, saveMaskSession, saveSavedMasks } from './mask-store'
import { SavedMasksGallery } from './SavedMasksGallery'
import '../../styles/mask.css'

type Props = {
  projectId?: string
  screens?: ProjectScreen[]
  sentPixelMaps?: SentPixelMapPayload[]
  advancedScreens?: SentPixelMapPayload[]
  savedMasks?: ScreenMaskEntry[]
  onSavedMasksChange?: (items: ScreenMaskEntry[]) => void
}

type TargetScreenItem = {
  id: string
  label: string
  imageDataUrl?: string
  columns: number
  rows: number
  widthPx: number
  heightPx: number
  disabledPanels: string[]
}

const COLOR_SWATCHES = [
  { label: 'Black', value: '#000000' },
  { label: 'Charcoal', value: '#101820' },
  { label: 'White', value: '#ffffff' },
]

type DragState =
  | { kind: 'vertex'; shapeId: string; index: number }
  | { kind: 'shape'; shapeId: string; startPoint: MaskPoint; initialShape: MaskShape }
  | { kind: 'create-rect'; startPoint: MaskPoint; currentPoint: MaskPoint }
  | { kind: 'create-circle'; startPoint: MaskPoint; currentPoint: MaskPoint }

export function MaskView({
  projectId,
  screens = [],
  sentPixelMaps = [],
  advancedScreens = [],
  savedMasks: externalSavedMasks,
  onSavedMasksChange,
}: Props) {
  const [uploadedScreens, setUploadedScreens] = useState<TargetScreenItem[]>([])
  const targetScreens = useMemo<TargetScreenItem[]>(() => {
    const list: TargetScreenItem[] = []
    for (const item of sentPixelMaps) {
      list.push({
        id: item.id,
        label: item.label || 'LED Screen',
        imageDataUrl: item.dataUrl || item.thumbnailUrl,
        columns: item.columns,
        rows: item.rows,
        widthPx: item.widthPx,
        heightPx: item.heightPx,
        disabledPanels: item.disabledPanels ?? [],
      })
    }
    for (const item of advancedScreens) {
      if (list.some((existing) => existing.id === item.id)) continue
      list.push({
        id: item.id,
        label: `${item.label} (Wiring)`,
        imageDataUrl: item.dataUrl || item.thumbnailUrl,
        columns: item.columns,
        rows: item.rows,
        widthPx: item.widthPx,
        heightPx: item.heightPx,
        disabledPanels: item.disabledPanels ?? [],
      })
    }
    for (const screen of screens) {
      if (list.some((existing) => existing.id === screen.id)) continue
      const tileW = screen.cabinetPixelWidth ?? Math.max(1, Math.round(((screen.cabinetWidthM ?? 0.5) * 1000) / Math.max(0.1, screen.pitchMm)))
      const tileH = screen.cabinetPixelHeight ?? Math.max(1, Math.round(((screen.cabinetHeightM ?? 0.5) * 1000) / Math.max(0.1, screen.pitchMm)))
      list.push({
        id: screen.id,
        label: screen.name || 'Project Screen',
        columns: screen.cabinetColumns,
        rows: screen.cabinetRows,
        widthPx: screen.cabinetColumns * tileW,
        heightPx: screen.cabinetRows * tileH,
        disabledPanels: [],
      })
    }
    return [...list, ...uploadedScreens]
  }, [sentPixelMaps, advancedScreens, screens, uploadedScreens])

  const initialSession = useMemo(() => loadMaskSession(projectId), [projectId])
  const [localSavedMasks, setLocalSavedMasks] = useState<ScreenMaskEntry[]>(
    () => externalSavedMasks ?? loadSavedMasks(projectId, sentPixelMaps),
  )
  const savedMasks = externalSavedMasks ?? localSavedMasks

  const [selectedScreenId, setSelectedScreenId] = useState<string>(
    () => initialSession?.selectedScreenId || targetScreens[0]?.id || '',
  )
  const [activeMaskId, setActiveMaskId] = useState<string | null>(initialSession?.activeMaskId ?? null)
  const [maskName, setMaskName] = useState<string>(initialSession?.maskName ?? '')
  const [tool, setTool] = useState<MaskTool>('draw-polygon')
  const [maskColor, setMaskColor] = useState<string>(initialSession?.maskColor ?? '#000000')
  const [invertMask, setInvertMask] = useState<boolean>(initialSession?.invertMask ?? false)
  const [shapes, setShapes] = useState<MaskShape[]>(initialSession?.shapes ?? [])
  const [draftPoints, setDraftPoints] = useState<MaskPoint[]>([])
  const [hoverPoint, setHoverPoint] = useState<MaskPoint | null>(null)
  const [selectedShapeId, setSelectedShapeId] = useState<string | null>(null)
  const [snapToGrid, setSnapToGrid] = useState<boolean>(initialSession?.snapToGrid ?? true)
  const [maskOpacity, setMaskOpacity] = useState<number>(initialSession?.maskOpacity ?? 0.88)
  const [statusMessage, setStatusMessage] = useState<string | undefined>()
  const [historyPast, setHistoryPast] = useState<MaskShape[][]>([])
  const [dragState, setDragState] = useState<DragState | null>(null)

  const svgRef = useRef<SVGSVGElement>(null)
  const uploadInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (externalSavedMasks) return
    setLocalSavedMasks(loadSavedMasks(projectId, sentPixelMaps))
  }, [projectId, externalSavedMasks, sentPixelMaps])

  useEffect(() => {
    if (!selectedScreenId && targetScreens[0]) {
      setSelectedScreenId(targetScreens[0].id)
    } else if (selectedScreenId && targetScreens.length > 0 && !targetScreens.some((s) => s.id === selectedScreenId)) {
      setSelectedScreenId(targetScreens[0].id)
    }
  }, [selectedScreenId, targetScreens])

  const activeScreen = useMemo(
    () => targetScreens.find((s) => s.id === selectedScreenId) ?? targetScreens[0],
    [targetScreens, selectedScreenId],
  )

  useEffect(() => {
    saveMaskSession(projectId, {
      selectedScreenId: activeScreen?.id ?? selectedScreenId,
      activeMaskId,
      maskName,
      maskColor,
      invertMask,
      shapes,
      snapToGrid,
      maskOpacity,
    })
  }, [projectId, activeScreen?.id, selectedScreenId, activeMaskId, maskName, maskColor, invertMask, shapes, snapToGrid, maskOpacity])

  function commitShapes(nextShapes: MaskShape[]) {
    setHistoryPast((past) => [...past.slice(-24), shapes])
    setShapes(nextShapes)
  }

  function updateSavedList(next: ScreenMaskEntry[]) {
    if (onSavedMasksChange) onSavedMasksChange(next)
    else {
      saveSavedMasks(projectId, next)
      setLocalSavedMasks(next)
    }
  }

  const closeDraftPolygon = useCallback(() => {
    if (draftPoints.length < 3) return
    const newShape: MaskShape = {
      id: makeMaskId('poly'),
      kind: 'polygon',
      points: draftPoints,
      closed: true,
      filled: true,
      fillColor: maskColor,
    }
    setHistoryPast((past) => [...past.slice(-24), shapes])
    setShapes((curr) => [...curr, newShape])
    setSelectedShapeId(newShape.id)
    setDraftPoints([])
  }, [draftPoints, maskColor, shapes])

  function handleUndo() {
    if (draftPoints.length > 0) {
      setDraftPoints((pts) => pts.slice(0, -1))
      return
    }
    if (historyPast.length === 0) return
    const prev = historyPast[historyPast.length - 1]
    setHistoryPast((past) => past.slice(0, -1))
    setShapes(prev)
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return
      if (event.key === 'Enter' && draftPoints.length >= 3) {
        event.preventDefault()
        closeDraftPolygon()
      } else if (event.key === 'Escape') {
        setDraftPoints([])
        setDragState(null)
      } else if (event.key === 'Backspace' && draftPoints.length > 0) {
        event.preventDefault()
        setDraftPoints((pts) => pts.slice(0, -1))
      } else if ((event.key === 'Delete' || event.key === 'Backspace') && selectedShapeId && draftPoints.length === 0) {
        event.preventDefault()
        setHistoryPast((past) => [...past.slice(-24), shapes])
        setShapes((curr) => curr.filter((s) => s.id !== selectedShapeId))
        setSelectedShapeId(null)
      } else if (event.key.toLowerCase() === 'i' && !event.ctrlKey && !event.metaKey) {
        setInvertMask((inv) => !inv)
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (draftPoints.length > 0) {
          setDraftPoints((pts) => pts.slice(0, -1))
        } else if (historyPast.length > 0) {
          const prev = historyPast[historyPast.length - 1]
          setHistoryPast((past) => past.slice(0, -1))
          setShapes(prev)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [closeDraftPolygon, draftPoints.length, historyPast, selectedShapeId, shapes])

  function resolvePointerNormalized(clientX: number, clientY: number): MaskPoint {
    const svg = svgRef.current
    if (!svg) return { x: 0.5, y: 0.5 }
    const rect = svg.getBoundingClientRect()
    const raw = {
      x: (clientX - rect.left) / Math.max(1, rect.width),
      y: (clientY - rect.top) / Math.max(1, rect.height),
    }
    return snapPointToGrid(raw, {
      columns: activeScreen?.columns,
      rows: activeScreen?.rows,
      enabled: snapToGrid,
    })
  }

  function handleCanvasPointerDown(event: React.PointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || !activeScreen) return
    const pt = resolvePointerNormalized(event.clientX, event.clientY)

    if (tool === 'fill') {
      const result = toggleFillOnShapeAtPoint(shapes, pt, maskColor)
      if (result.hitId) {
        commitShapes(result.shapes)
        setSelectedShapeId(result.hitId)
        setStatusMessage('Updated shape fill')
      } else {
        setStatusMessage('Click inside a closed shape to fill it')
      }
      return
    }

    if (tool === 'draw-polygon') {
      if (draftPoints.length >= 3 && distanceNormalized(pt, draftPoints[0]) <= 0.03) {
        closeDraftPolygon()
        return
      }
      setDraftPoints((curr) => [...curr, pt])
      return
    }

    if (tool === 'draw-rect') {
      setDragState({ kind: 'create-rect', startPoint: pt, currentPoint: pt })
      return
    }

    if (tool === 'draw-circle') {
      setDragState({ kind: 'create-circle', startPoint: pt, currentPoint: pt })
      return
    }

    if (tool === 'select') {
      const hit = findTopmostShapeAtPoint(shapes, pt)
      if (hit) {
        setSelectedShapeId(hit.id)
        setDragState({ kind: 'shape', shapeId: hit.id, startPoint: pt, initialShape: structuredClone(hit) })
      } else {
        setSelectedShapeId(null)
      }
    }
  }

  function handleVertexPointerDown(event: React.PointerEvent<SVGCircleElement>, shapeId: string, index: number) {
    event.stopPropagation()
    if (tool === 'fill') return
    setSelectedShapeId(shapeId)
    setHistoryPast((past) => [...past.slice(-24), shapes])
    setDragState({ kind: 'vertex', shapeId, index })
  }

  function handleCanvasPointerMove(event: React.PointerEvent<SVGSVGElement>) {
    const pt = resolvePointerNormalized(event.clientX, event.clientY)
    setHoverPoint(pt)
    if (!dragState) return

    if (dragState.kind === 'create-rect' || dragState.kind === 'create-circle') {
      setDragState({ ...dragState, currentPoint: pt })
      return
    }

    if (dragState.kind === 'vertex') {
      setShapes((curr) =>
        curr.map((shape) => {
          if (shape.id !== dragState.shapeId) return shape
          if (shape.kind === 'polygon') {
            return {
              ...shape,
              points: shape.points.map((p, idx) => (idx === dragState.index ? pt : p)),
            }
          }
          if (shape.kind === 'rect') {
            const x1 = shape.x
            const y1 = shape.y
            const x2 = shape.x + shape.width
            const y2 = shape.y + shape.height
            const nx1 = dragState.index === 0 || dragState.index === 3 ? pt.x : x1
            const nx2 = dragState.index === 1 || dragState.index === 2 ? pt.x : x2
            const ny1 = dragState.index === 0 || dragState.index === 1 ? pt.y : y1
            const ny2 = dragState.index === 2 || dragState.index === 3 ? pt.y : y2
            return {
              ...shape,
              x: Math.min(nx1, nx2),
              y: Math.min(ny1, ny2),
              width: Math.max(0.02, Math.abs(nx2 - nx1)),
              height: Math.max(0.02, Math.abs(ny2 - ny1)),
            }
          }
          return {
            ...shape,
            rx: dragState.index === 1 || dragState.index === 3 ? Math.max(0.02, Math.abs(pt.x - shape.cx)) : shape.rx,
            ry: dragState.index === 0 || dragState.index === 2 ? Math.max(0.02, Math.abs(pt.y - shape.cy)) : shape.ry,
          }
        }),
      )
      return
    }

    if (dragState.kind === 'shape') {
      const dx = pt.x - dragState.startPoint.x
      const dy = pt.y - dragState.startPoint.y
      const init = dragState.initialShape
      setShapes((curr) =>
        curr.map((shape) => {
          if (shape.id !== dragState.shapeId) return shape
          if (init.kind === 'polygon') {
            return { ...init, points: init.points.map((p) => clampPoint({ x: p.x + dx, y: p.y + dy })) }
          }
          if (init.kind === 'rect') {
            return {
              ...init,
              x: clamp01(Math.min(1 - init.width, init.x + dx)),
              y: clamp01(Math.min(1 - init.height, init.y + dy)),
            }
          }
          return {
            ...init,
            cx: clamp01(init.cx + dx),
            cy: clamp01(init.cy + dy),
          }
        }),
      )
    }
  }

  function handleCanvasPointerUp() {
    if (!dragState) return
    if (dragState.kind === 'create-rect') {
      const x = Math.min(dragState.startPoint.x, dragState.currentPoint.x)
      const y = Math.min(dragState.startPoint.y, dragState.currentPoint.y)
      const width = Math.abs(dragState.currentPoint.x - dragState.startPoint.x)
      const height = Math.abs(dragState.currentPoint.y - dragState.startPoint.y)
      if (width >= 0.02 && height >= 0.02) {
        const shape: MaskShape = { id: makeMaskId('rect'), kind: 'rect', x, y, width, height, filled: true, fillColor: maskColor }
        commitShapes([...shapes, shape])
        setSelectedShapeId(shape.id)
      }
    } else if (dragState.kind === 'create-circle') {
      const cx = (dragState.startPoint.x + dragState.currentPoint.x) / 2
      const cy = (dragState.startPoint.y + dragState.currentPoint.y) / 2
      const rx = Math.abs(dragState.currentPoint.x - dragState.startPoint.x) / 2
      const ry = Math.abs(dragState.currentPoint.y - dragState.startPoint.y) / 2
      if (rx >= 0.015 && ry >= 0.015) {
        const shape: MaskShape = { id: makeMaskId('circle'), kind: 'circle', cx, cy, rx, ry, filled: true, fillColor: maskColor }
        commitShapes([...shapes, shape])
        setSelectedShapeId(shape.id)
      }
    }
    setDragState(null)
  }

  async function buildCurrentMaskEntry(existingId?: string, existingCreatedAt?: number): Promise<ScreenMaskEntry | null> {
    if (!activeScreen) return null
    const now = Date.now()
    const maskedDataUrl = await renderMaskedScreenToDataUrl({
      imageDataUrl: activeScreen.imageDataUrl,
      columns: activeScreen.columns,
      rows: activeScreen.rows,
      widthPx: activeScreen.widthPx,
      heightPx: activeScreen.heightPx,
      disabledPanels: activeScreen.disabledPanels,
      label: activeScreen.label,
      shapes,
      maskColor,
      invertMask,
    })
    const name = maskName.trim() || `${activeScreen.label} Mask`
    return {
      id: existingId ?? makeMaskId('mask'),
      screenId: activeScreen.id,
      screenLabel: activeScreen.label,
      name,
      sourceImageUrl: activeScreen.id.startsWith('upload:') ? activeScreen.imageDataUrl : undefined,
      columns: activeScreen.columns,
      rows: activeScreen.rows,
      widthPx: activeScreen.widthPx,
      heightPx: activeScreen.heightPx,
      shapes: structuredClone(shapes),
      maskColor,
      invertMask,
      maskedDataUrl,
      thumbnailUrl: maskedDataUrl,
      createdAt: existingCreatedAt ?? now,
      updatedAt: now,
    }
  }

  async function handleSaveNewMask() {
    const entry = await buildCurrentMaskEntry()
    if (!entry) return
    setActiveMaskId(entry.id)
    setMaskName(entry.name)
    updateSavedList([entry, ...savedMasks])
    setStatusMessage(`Saved "${entry.name}" — ready in Documents`)
  }

  async function handleSaveToItem(id: string) {
    const existing = savedMasks.find((item) => item.id === id)
    if (!existing) return
    const updated = await buildCurrentMaskEntry(existing.id, existing.createdAt)
    if (!updated) return
    setActiveMaskId(updated.id)
    updateSavedList(savedMasks.map((item) => (item.id === id ? updated : item)))
    setStatusMessage(`Updated "${updated.name}"`)
  }

  function handleLoadMask(entry: ScreenMaskEntry) {
    setSelectedScreenId(entry.screenId)
    setActiveMaskId(entry.id)
    setMaskName(entry.name)
    setMaskColor(entry.maskColor)
    setInvertMask(entry.invertMask)
    setShapes(structuredClone(entry.shapes))
    setDraftPoints([])
    setSelectedShapeId(entry.shapes[0]?.id ?? null)
    setStatusMessage(`Loaded "${entry.name}"`)
  }

  async function handleDownloadPng() {
    if (!activeScreen) return
    const dataUrl = await renderMaskedScreenToDataUrl({
      imageDataUrl: activeScreen.imageDataUrl,
      columns: activeScreen.columns,
      rows: activeScreen.rows,
      widthPx: activeScreen.widthPx,
      heightPx: activeScreen.heightPx,
      disabledPanels: activeScreen.disabledPanels,
      label: activeScreen.label,
      shapes,
      maskColor,
      invertMask,
    })
    const link = document.createElement('a')
    link.href = dataUrl
    const base = (maskName.trim() || `${activeScreen.label}-mask`).replace(/[^a-z0-9-_]+/gi, '-').toLowerCase()
    link.download = `${base}.png`
    link.click()
  }

  async function handleUploadScreenImage(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    try {
      const dataUrl = await readImageFileAsDataUrl(file)
      const id = makeMaskId('upload')
      const label = file.name.replace(/\.[^.]+$/, '') || 'Uploaded Screen'
      const item: TargetScreenItem = {
        id,
        label,
        imageDataUrl: dataUrl,
        columns: 12,
        rows: 6,
        widthPx: 1200,
        heightPx: 675,
        disabledPanels: [],
      }
      setUploadedScreens((prev) => [...prev, item])
      setSelectedScreenId(id)
      setMaskName(`${label} Mask`)
    } catch {
      setStatusMessage('Unable to read image file.')
    }
  }

  const vw = 1000
  const vh = activeScreen ? Math.max(220, Math.round((vw * activeScreen.heightPx) / Math.max(1, activeScreen.widthPx))) : 560
  const inverseOverlayPath = !invertMask ? buildInverseOverlaySvgPath(shapes, vw, vh) : ''

  return (
    <section className="mask-studio" aria-labelledby="mask-title">
      <div className="mask-topbar">
        <div>
          <p className="app-kicker">Mask · custom LED aperture &amp; cutout studio</p>
          <h2 id="mask-title">Screen Mask Editor</h2>
        </div>
        {statusMessage && <span className="calculation-status">{statusMessage}</span>}
      </div>

      <div className="mask-toolbar" role="toolbar" aria-label="Mask drawing tools">
        <div className="mask-toolgroup">
          <span className="mask-toolgroup-label">Tools</span>
          <button type="button" aria-pressed={tool === 'draw-polygon'} onClick={() => setTool('draw-polygon')}>
            Draw Points
          </button>
          <button type="button" aria-pressed={tool === 'draw-rect'} onClick={() => setTool('draw-rect')}>
            Rectangle
          </button>
          <button type="button" aria-pressed={tool === 'draw-circle'} onClick={() => setTool('draw-circle')}>
            Circle
          </button>
          <button type="button" aria-pressed={tool === 'select'} onClick={() => setTool('select')}>
            Edit / Move
          </button>
          <button type="button" aria-pressed={tool === 'fill'} onClick={() => setTool('fill')}>
            Color Fill
          </button>
        </div>

        <div className="mask-toolgroup">
          <span className="mask-toolgroup-label">Mask</span>
          <button
            type="button"
            aria-pressed={invertMask}
            onClick={() => setInvertMask((v) => !v)}
          >
            {invertMask ? 'Invert: ON (Mask Inside)' : 'Invert: OFF (Mask Outside)'}
          </button>
          <button type="button" disabled={draftPoints.length < 3} onClick={closeDraftPolygon}>
            Close Shape
          </button>
          <button type="button" disabled={draftPoints.length === 0 && historyPast.length === 0} onClick={handleUndo}>
            Undo
          </button>
          <button
            type="button"
            disabled={shapes.length === 0 && draftPoints.length === 0}
            onClick={() => {
              commitShapes([])
              setDraftPoints([])
              setSelectedShapeId(null)
            }}
          >
            Clear
          </button>
        </div>

        <div className="mask-toolbar-actions">
          <button type="button" className="mask-btn-save" disabled={!activeScreen} onClick={handleSaveNewMask}>
            Save Mask
          </button>
          {activeMaskId && savedMasks.some((m) => m.id === activeMaskId) && (
            <button type="button" className="mask-btn-primary" onClick={() => handleSaveToItem(activeMaskId)}>
              Update Saved
            </button>
          )}
          <button type="button" className="mask-btn" disabled={!activeScreen} onClick={handleDownloadPng}>
            PNG
          </button>
        </div>
      </div>

      <div className="mask-workspace">
        <aside className="mask-sidebar" aria-label="Mask settings and shapes">
          <section className="mask-card">
            <h3>1. Select Screen</h3>
            <label className="mask-field">
              <span>Screen to mask</span>
              <select
                aria-label="Select screen to mask"
                value={activeScreen?.id ?? ''}
                onChange={(e) => {
                  const nextId = e.target.value
                  setSelectedScreenId(nextId)
                  const found = targetScreens.find((s) => s.id === nextId)
                  setActiveMaskId(null)
                  setMaskName(found ? `${found.label} Mask` : '')
                }}
              >
                {targetScreens.length === 0 ? (
                  <option value="">No screens available</option>
                ) : (
                  targetScreens.map((scr) => (
                    <option key={scr.id} value={scr.id}>
                      {scr.label} ({scr.widthPx}×{scr.heightPx})
                    </option>
                  ))
                )}
              </select>
            </label>
            <button type="button" className="mask-small-btn" onClick={() => uploadInputRef.current?.click()}>
              Upload custom screen image
            </button>
            <input
              ref={uploadInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="visually-hidden"
              aria-label="Upload screen image for masking"
              onChange={handleUploadScreenImage}
            />
          </section>

          <section className="mask-card">
            <h3>2. Color Fill &amp; Invert</h3>
            <div className="mask-swatch-row">
              {COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch.value}
                  type="button"
                  className="mask-swatch"
                  title={swatch.label}
                  aria-label={`Mask color ${swatch.label}`}
                  aria-pressed={maskColor.toLowerCase() === swatch.value}
                  style={{ backgroundColor: swatch.value }}
                  onClick={() => setMaskColor(swatch.value)}
                />
              ))}
              <input
                type="color"
                aria-label="Mask fill color"
                className="mask-color-picker"
                value={maskColor}
                onChange={(e) => setMaskColor(e.target.value)}
              />
              <span style={{ fontSize: 11, color: '#93aeb6' }}>{maskColor.toUpperCase()}</span>
            </div>

            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="mask-small-btn"
                disabled={shapes.length === 0}
                onClick={() => commitShapes(shapes.map((s) => ({ ...s, filled: true, fillColor: maskColor })))}
              >
                Fill all shapes
              </button>
              <button
                type="button"
                className="mask-small-btn"
                disabled={shapes.length === 0}
                onClick={() => commitShapes(shapes.map((s) => ({ ...s, filled: false })))}
              >
                Unfill all
              </button>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={invertMask}
                onChange={(e) => setInvertMask(e.target.checked)}
              />
              <span>Invert mask (fill inside shapes instead of outside)</span>
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={snapToGrid}
                onChange={(e) => setSnapToGrid(e.target.checked)}
              />
              <span>Snap points to cabinet grid</span>
            </label>

            <label className="mask-field">
              <span>Preview mask opacity ({Math.round(maskOpacity * 100)}%)</span>
              <input
                type="range"
                min={0.25}
                max={1}
                step={0.05}
                value={maskOpacity}
                onChange={(e) => setMaskOpacity(Number(e.target.value))}
              />
            </label>
          </section>

          <section className="mask-card">
            <h3>3. Starter Shapes (Drag Points)</h3>
            <div className="mask-preset-grid">
              <button
                type="button"
                className="mask-small-btn"
                onClick={() => commitShapes([...shapes, createStarterMaskShape('trapezoid', maskColor)])}
              >
                Trapezoid
              </button>
              <button
                type="button"
                className="mask-small-btn"
                onClick={() => commitShapes([...shapes, createStarterMaskShape('wing-left', maskColor)])}
              >
                Left Slope
              </button>
              <button
                type="button"
                className="mask-small-btn"
                onClick={() => commitShapes([...shapes, createStarterMaskShape('wing-right', maskColor)])}
              >
                Right Slope
              </button>
              <button
                type="button"
                className="mask-small-btn"
                onClick={() => commitShapes([...shapes, createStarterMaskShape('arch', maskColor)])}
              >
                Arch
              </button>
              <button
                type="button"
                className="mask-small-btn"
                onClick={() => commitShapes([...shapes, createStarterMaskShape('circle', maskColor)])}
              >
                Circle
              </button>
              <button
                type="button"
                className="mask-small-btn"
                onClick={() => commitShapes([...shapes, createStarterMaskShape('rect', maskColor)])}
              >
                Rect
              </button>
            </div>
          </section>

          <section className="mask-card">
            <h3>4. Drawn Regions ({shapes.length})</h3>
            <label className="mask-field">
              <span>Mask name</span>
              <input
                type="text"
                placeholder={activeScreen ? `${activeScreen.label} Mask` : 'Custom screen mask'}
                value={maskName}
                onChange={(e) => setMaskName(e.target.value)}
              />
            </label>

            {shapes.length === 0 ? (
              <p style={{ margin: 0, fontSize: 11.5, color: '#93aeb6' }}>
                Click points on the screen to trace a polygon, or pick Rectangle / Circle / Starter Shape.
              </p>
            ) : (
              <div className="mask-shape-list">
                {shapes.map((shape, index) => (
                  <div
                    key={shape.id}
                    className={`mask-shape-row${selectedShapeId === shape.id ? ' is-selected' : ''}`}
                  >
                    <button
                      type="button"
                      style={{ background: 'transparent', border: 0, color: 'inherit', padding: 0, cursor: 'pointer', textAlign: 'left' }}
                      onClick={() => setSelectedShapeId(shape.id)}
                    >
                      #{index + 1} {shape.kind} ({shape.filled ? 'Filled' : 'Unfilled'})
                    </button>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button
                        type="button"
                        className="mask-small-btn"
                        onClick={() =>
                          commitShapes(
                            shapes.map((s) =>
                              s.id === shape.id ? { ...s, filled: !s.filled, fillColor: maskColor } : s,
                            ),
                          )
                        }
                      >
                        {shape.filled ? 'Unfill' : 'Fill'}
                      </button>
                      <button
                        type="button"
                        className="mask-small-btn"
                        aria-label={`Remove shape ${index + 1}`}
                        onClick={() => {
                          commitShapes(shapes.filter((s) => s.id !== shape.id))
                          if (selectedShapeId === shape.id) setSelectedShapeId(null)
                        }}
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>

        <div className="mask-stage-column">
          <div className="mask-canvas-viewport">
            {activeScreen ? (
              <div className="mask-canvas-frame" style={{ aspectRatio: `${vw} / ${vh}`, width: 'min(100%, 860px)' }}>
                {activeScreen.imageDataUrl ? (
                  <img className="mask-base-img" src={activeScreen.imageDataUrl} alt={activeScreen.label} />
                ) : (
                  <svg className="mask-base-img" viewBox={`0 0 ${vw} ${vh}`} aria-label={activeScreen.label}>
                    <rect width={vw} height={vh} fill="#1d4458" />
                    {Array.from({ length: activeScreen.rows }, (_, r) =>
                      Array.from({ length: activeScreen.columns }, (_, c) => {
                        if (activeScreen.disabledPanels.includes(`${c},${r}`)) return null
                        const cw = vw / activeScreen.columns
                        const ch = vh / activeScreen.rows
                        return (
                          <rect
                            key={`${c}-${r}`}
                            x={c * cw}
                            y={r * ch}
                            width={cw}
                            height={ch}
                            fill={(r + c) % 2 === 0 ? '#4298db' : '#f2a124'}
                            stroke="#14202b"
                            strokeWidth={1.5}
                          />
                        )
                      }),
                    )}
                  </svg>
                )}

                <svg
                  ref={svgRef}
                  className="mask-overlay-svg"
                  viewBox={`0 0 ${vw} ${vh}`}
                  role="img"
                  aria-label="Interactive mask drawing canvas"
                  onPointerDown={handleCanvasPointerDown}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerUp={handleCanvasPointerUp}
                  onDoubleClick={() => {
                    if (tool === 'draw-polygon' && draftPoints.length >= 3) closeDraftPolygon()
                  }}
                >
                  {!invertMask && inverseOverlayPath && (
                    <path
                      d={inverseOverlayPath}
                      fill={maskColor}
                      fillOpacity={maskOpacity}
                      fillRule="evenodd"
                      pointerEvents="none"
                    />
                  )}

                  {shapes.map((shape) => {
                    const d = buildShapeSvgPath(shape, vw, vh)
                    const isSelected = selectedShapeId === shape.id
                    return (
                      <g key={shape.id}>
                        <path
                          d={d}
                          fill={invertMask && shape.filled ? shape.fillColor || maskColor : 'transparent'}
                          fillOpacity={invertMask && shape.filled ? maskOpacity : 0}
                          stroke={isSelected ? '#70d9d0' : '#4ecdc4'}
                          strokeWidth={isSelected ? 3 : 2}
                          strokeDasharray={shape.filled ? undefined : '8 5'}
                        />
                        {getShapeVertices(shape).map((pt, idx) => (
                          <circle
                            key={`${shape.id}-v-${idx}`}
                            cx={pt.x * vw}
                            cy={pt.y * vh}
                            r={7}
                            fill={isSelected ? '#ff9f2c' : '#ffffff'}
                            stroke="#0a1015"
                            strokeWidth={2}
                            style={{ cursor: 'grab' }}
                            onPointerDown={(e) => handleVertexPointerDown(e, shape.id, idx)}
                          />
                        ))}
                      </g>
                    )
                  })}

                  {(dragState?.kind === 'create-rect' || dragState?.kind === 'create-circle') && (
                    <path
                      d={buildShapeSvgPath(
                        dragState.kind === 'create-rect'
                          ? {
                              id: 'preview',
                              kind: 'rect',
                              x: Math.min(dragState.startPoint.x, dragState.currentPoint.x),
                              y: Math.min(dragState.startPoint.y, dragState.currentPoint.y),
                              width: Math.abs(dragState.currentPoint.x - dragState.startPoint.x),
                              height: Math.abs(dragState.currentPoint.y - dragState.startPoint.y),
                              filled: true,
                            }
                          : {
                              id: 'preview',
                              kind: 'circle',
                              cx: (dragState.startPoint.x + dragState.currentPoint.x) / 2,
                              cy: (dragState.startPoint.y + dragState.currentPoint.y) / 2,
                              rx: Math.abs(dragState.currentPoint.x - dragState.startPoint.x) / 2,
                              ry: Math.abs(dragState.currentPoint.y - dragState.startPoint.y) / 2,
                              filled: true,
                            },
                        vw,
                        vh,
                      )}
                      fill="rgba(112, 217, 208, 0.25)"
                      stroke="#70d9d0"
                      strokeWidth={2.5}
                      strokeDasharray="6 4"
                      pointerEvents="none"
                    />
                  )}

                  {draftPoints.length > 0 && (
                    <g pointerEvents="none">
                      <polyline
                        points={[...draftPoints, ...(hoverPoint ? [hoverPoint] : [])]
                          .map((pt) => `${(pt.x * vw).toFixed(1)},${(pt.y * vh).toFixed(1)}`)
                          .join(' ')}
                        fill="none"
                        stroke="#70d9d0"
                        strokeWidth={2.5}
                        strokeDasharray="6 4"
                      />
                      {draftPoints.map((pt, idx) => (
                        <circle
                          key={`draft-${idx}`}
                          cx={pt.x * vw}
                          cy={pt.y * vh}
                          r={idx === 0 && draftPoints.length >= 3 ? 9 : 6}
                          fill={idx === 0 && draftPoints.length >= 3 ? '#2ecc71' : '#70d9d0'}
                          stroke="#0a1015"
                          strokeWidth={2}
                        />
                      ))}
                    </g>
                  )}
                </svg>
              </div>
            ) : (
              <p className="sent-gallery-empty">
                Send a screen from PixelMap or upload a screen image to create custom masks.
              </p>
            )}
          </div>

          <div className="mask-hint-bar">
            <span>
              Click to add points · Click green start point or press Enter to close · Drag handles to adjust · Fill tool: click shape to fill · I: invert mask
            </span>
            <span>
              {activeScreen ? `${activeScreen.label} · ${activeScreen.columns}×${activeScreen.rows} panels` : 'No screen'}
            </span>
          </div>
        </div>
      </div>

      <SavedMasksGallery
        items={savedMasks}
        activeId={activeMaskId}
        statusMessage={statusMessage}
        onSaveCurrent={handleSaveNewMask}
        onLoad={handleLoadMask}
        onSaveToItem={handleSaveToItem}
        onRenameItem={(id, nextName) =>
          updateSavedList(savedMasks.map((item) => (item.id === id ? { ...item, name: nextName, updatedAt: Date.now() } : item)))
        }
        onDeleteItem={(id) => {
          updateSavedList(savedMasks.filter((item) => item.id !== id))
          if (activeMaskId === id) setActiveMaskId(null)
        }}
        onClearAll={() => {
          updateSavedList([])
          setActiveMaskId(null)
        }}
        onImportList={(imported) => updateSavedList(imported)}
      />
    </section>
  )
}
