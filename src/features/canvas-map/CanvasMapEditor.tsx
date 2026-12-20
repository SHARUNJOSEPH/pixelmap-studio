import { useEffect, useMemo, useRef, useState } from 'react'
import { createCanvasMapObject, moveCanvasMapObject, resetCanvasMapObjectSize, resizeCanvasMapObject, snapCanvasMapObjectPosition, type CanvasMapObject } from './canvas-map-model'
import { loadCanvasComposition, loadSavedCanvases, saveCanvasComposition, saveSavedCanvases, type SavedCanvasEntry, type SentPixelMapPayload } from '../pixel-map/sent-screens-store'
import { SavedCanvasesGallery } from './SavedCanvasesGallery'

type CanvasMapEditorProps = {
  projectId?: string
  columns: number
  rows: number
  disabledPanels: string[]
  label?: string
  imageDataUrl?: string
  sentPixelMaps?: SentPixelMapPayload[]
  onSentPixelMapsChange?: (items: SentPixelMapPayload[]) => void
  savedCanvases?: SavedCanvasEntry[]
  onSavedCanvasesChange?: (items: SavedCanvasEntry[]) => void
  onObjectChange?: (object: CanvasMapObject) => void
}

type CommittedNumberInputProps = {
  value: number
  min: number
  ariaLabel?: string
  onCommit: (next: number) => void
}

function CommittedNumberInput({ value, min, ariaLabel, onCommit }: CommittedNumberInputProps) {
  const [draft, setDraft] = useState(String(Math.round(value)))
  const [editing, setEditing] = useState(false)
  const [focused, setFocused] = useState(false)
  const displayValue = editing ? draft : String(Math.round(value))

  function commit(raw: string) {
    const parsed = Number(raw)
    const next = raw.trim() !== '' && Number.isFinite(parsed)
      ? Math.max(min, Math.round(parsed))
      : Math.max(min, Math.round(value))
    setDraft(String(next))
    setEditing(false)
    onCommit(next)
  }

  return (
    <input
      type="number"
      min={min}
      aria-label={ariaLabel}
      value={displayValue}
      onFocus={() => {
        setFocused(true)
        setDraft(String(Math.round(value)))
        setEditing(true)
      }}
      onChange={(event) => {
        const raw = event.target.value
        setDraft(raw)
        const parsed = Number(raw)
        if (raw.trim() !== '' && Number.isFinite(parsed) && parsed >= min) {
          onCommit(Math.round(parsed))
          setEditing(focused)
        } else {
          setEditing(true)
        }
      }}
      onBlur={(event) => {
        setFocused(false)
        commit(event.target.value)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          setFocused(false)
          commit(event.currentTarget.value)
          event.currentTarget.blur()
        } else if (event.key === 'Escape') {
          setFocused(false)
          setDraft(String(Math.round(value)))
          setEditing(false)
          event.currentTarget.blur()
        }
      }}
    />
  )
}

export function CanvasMapEditor({
  projectId,
  columns,
  rows,
  disabledPanels,
  label,
  imageDataUrl,
  sentPixelMaps = [],
  onSentPixelMapsChange,
  savedCanvases,
  onSavedCanvasesChange,
  onObjectChange,
}: CanvasMapEditorProps) {
  const initialComposition = useMemo(() => loadCanvasComposition(projectId), [projectId])
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map())
  const seenSentIdsRef = useRef<Set<string>>(
    new Set(initialComposition?.knownSentIds ?? sentPixelMaps.map((item) => item.id)),
  )
  const [imageTick, setImageTick] = useState(0)
  const [logicalWidth, setLogicalWidth] = useState(() => initialComposition?.logicalWidth ?? 3840)
  const [logicalHeight, setLogicalHeight] = useState(() => initialComposition?.logicalHeight ?? 2160)
  const [canvasBgColor, setCanvasBgColor] = useState(() => initialComposition?.canvasBgColor ?? '#243640')
  const [canvasName, setCanvasName] = useState(() => initialComposition?.canvasName ?? '')
  const [activeSavedCanvasId, setActiveSavedCanvasId] = useState<string | null>(() => initialComposition?.activeSavedCanvasId ?? null)
  const [localSavedCanvases, setLocalSavedCanvases] = useState<SavedCanvasEntry[]>(() => (
    projectId ? loadSavedCanvases(projectId) : []
  ))
  const [savedStatusMessage, setSavedStatusMessage] = useState<string | undefined>()
  const [zoom, setZoom] = useState(0.32)
  const [autoFit, setAutoFit] = useState(true)
  const [magnetEnabled, setMagnetEnabled] = useState(() => initialComposition?.magnetEnabled ?? true)
  const [snapGuides, setSnapGuides] = useState<{ x?: number; y?: number }>({})
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [objects, setObjects] = useState<CanvasMapObject[]>(() => {
    if (initialComposition) {
      const sentById = new Map(sentPixelMaps.map((item) => [item.id, item]))
      return initialComposition.objects.map((obj) => {
        if (!obj.sourceId) return obj
        const match = sentById.get(obj.sourceId)
        if (!match) return obj
        return {
          ...obj,
          label: match.label,
          columns: match.columns,
          rows: match.rows,
          originalWidth: obj.originalWidth ?? match.widthPx,
          originalHeight: obj.originalHeight ?? match.heightPx,
          disabledPanels: [...match.disabledPanels],
          ...(match.dataUrl ? { imageDataUrl: match.dataUrl } : {}),
        }
      })
    }
    if (sentPixelMaps.length > 0) {
      const first = sentPixelMaps[0]
      return [
        createCanvasMapObject({
          id: 'obj-' + first.id,
          sourceId: first.id,
          label: first.label,
          columns: first.columns,
          rows: first.rows,
          width: first.widthPx,
          height: first.heightPx,
          x: 80,
          y: 80,
          disabledPanels: first.disabledPanels,
          imageDataUrl: first.dataUrl,
        }),
      ]
    }
    return [createCanvasMapObject({ columns, rows, label, disabledPanels, imageDataUrl })]
  })
  const [selectedId, setSelectedId] = useState<string | null>(() => (
    initialComposition && initialComposition.selectedId !== undefined
      ? initialComposition.selectedId
      : (objects[0]?.id ?? null)
  ))
  const [dragging, setDragging] = useState(false)
  const dragOrigin = useRef<{ x: number; y: number; objectX: number; objectY: number; id: string } | undefined>(undefined)

  useEffect(() => {
    if (!projectId) return
    saveCanvasComposition(projectId, {
      logicalWidth,
      logicalHeight,
      canvasBgColor,
      magnetEnabled,
      canvasName,
      activeSavedCanvasId,
      selectedId,
      knownSentIds: [...seenSentIdsRef.current],
      objects,
    })
  }, [projectId, logicalWidth, logicalHeight, canvasBgColor, magnetEnabled, canvasName, activeSavedCanvasId, selectedId, objects, sentPixelMaps])

  const selectedObject = useMemo(
    () => objects.find((item) => item.id === selectedId) ?? objects[0],
    [objects, selectedId],
  )

  useEffect(() => {
    if (sentPixelMaps.length === 0) {
      setObjects((current) => {
        if (current.length !== 1 || current[0].sourceId) return current
        return [{ ...current[0], columns, rows, ...(label ? { label } : {}), disabledPanels: [...disabledPanels], ...(imageDataUrl ? { imageDataUrl } : {}) }]
      })
      return
    }

    const byId = new Map(sentPixelMaps.map((item) => [item.id, item]))
    const newlyAdded = sentPixelMaps.filter((item) => !seenSentIdsRef.current.has(item.id))
    for (const item of newlyAdded) seenSentIdsRef.current.add(item.id)

    setObjects((current) => {
      const updated = current.map((obj) => {
        if (!obj.sourceId) return obj
        const match = byId.get(obj.sourceId)
        if (!match) return obj
        return {
          ...obj,
          label: match.label,
          columns: match.columns,
          rows: match.rows,
          originalWidth: match.widthPx,
          originalHeight: match.heightPx,
          disabledPanels: [...match.disabledPanels],
          ...(match.dataUrl ? { imageDataUrl: match.dataUrl } : {}),
        }
      })

      if (newlyAdded.length === 0) return updated

      const next = [...updated]
      for (const item of newlyAdded) {
        const offset = (next.length * 60) % 360
        next.push(
          createCanvasMapObject({
            id: 'obj-' + item.id + '-' + next.length,
            sourceId: item.id,
            label: item.label,
            columns: item.columns,
            rows: item.rows,
            width: item.widthPx,
            height: item.heightPx,
            x: 80 + offset,
            y: 80 + offset,
            disabledPanels: item.disabledPanels,
            imageDataUrl: item.dataUrl,
          }),
        )
      }
      return next
    })
  }, [sentPixelMaps, columns, rows, label, disabledPanels, imageDataUrl])

  useEffect(() => {
    const urls = new Set<string>()
    for (const item of sentPixelMaps) if (item.dataUrl) urls.add(item.dataUrl)
    for (const obj of objects) if (obj.imageDataUrl) urls.add(obj.imageDataUrl)
    if (imageDataUrl) urls.add(imageDataUrl)

    for (const url of urls) {
      if (imageCacheRef.current.has(url)) continue
      const img = new Image()
      img.onload = () => setImageTick((v) => v + 1)
      img.src = url
      imageCacheRef.current.set(url, img)
    }
  }, [sentPixelMaps, objects, imageDataUrl])

  useEffect(() => {
    if (selectedObject) onObjectChange?.(selectedObject)
  }, [selectedObject, onObjectChange])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = Math.max(1, Math.round(logicalWidth * dpr))
    canvas.height = Math.max(1, Math.round(logicalHeight * dpr))
    canvas.style.width = Math.max(1, Math.floor(logicalWidth * zoom)) + 'px'
    canvas.style.height = Math.max(1, Math.floor(logicalHeight * zoom)) + 'px'
    const context = canvas.getContext('2d')
    if (!context) return
    renderScene(context, canvas.width / logicalWidth, canvas.height / logicalHeight, false)
  })

  function renderScene(context: CanvasRenderingContext2D, scaleX: number, scaleY: number, forExport: boolean) {
    context.setTransform(scaleX, 0, 0, scaleY, 0, 0)
    context.fillStyle = canvasBgColor
    context.fillRect(0, 0, logicalWidth, logicalHeight)
    if (!forExport) {
      const cleanHex = canvasBgColor.replace('#', '')
      const rgbSum = cleanHex.length === 6
        ? parseInt(cleanHex.slice(0, 2), 16) + parseInt(cleanHex.slice(2, 4), 16) + parseInt(cleanHex.slice(4, 6), 16)
        : 0
      context.strokeStyle = rgbSum > 380 ? 'rgba(15, 23, 42, 0.16)' : 'rgba(148, 194, 204, 0.22)'
      context.lineWidth = 1
      for (let x = 0; x <= logicalWidth; x += 100) { context.beginPath(); context.moveTo(x, 0); context.lineTo(x, logicalHeight); context.stroke() }
      for (let y = 0; y <= logicalHeight; y += 100) { context.beginPath(); context.moveTo(0, y); context.lineTo(logicalWidth, y); context.stroke() }
    }

    for (const obj of objects) {
      context.save()
      context.translate(obj.x + obj.width / 2, obj.y + obj.height / 2)
      context.rotate((obj.rotation * Math.PI) / 180)
      const cached = obj.imageDataUrl ? imageCacheRef.current.get(obj.imageDataUrl) : undefined
      if (cached && cached.complete && cached.naturalWidth > 0) {
        context.drawImage(cached, -obj.width / 2, -obj.height / 2, obj.width, obj.height)
      } else {
        const panelWidth = obj.width / obj.columns
        const panelHeight = obj.height / obj.rows
        for (let row = 0; row < obj.rows; row += 1) {
          for (let column = 0; column < obj.columns; column += 1) {
            const key = column + ',' + row
            context.fillStyle = obj.disabledPanels.includes(key) ? '#321c1c' : ((column + row) % 2 === 0 ? '#17484a' : '#23636a')
            context.fillRect(-obj.width / 2 + column * panelWidth, -obj.height / 2 + row * panelHeight, panelWidth, panelHeight)
            context.strokeStyle = '#70d9d066'
            context.strokeRect(-obj.width / 2 + column * panelWidth, -obj.height / 2 + row * panelHeight, panelWidth, panelHeight)
          }
        }
        context.fillStyle = '#e8f1f4'
        context.font = '24px Segoe UI'
        context.textAlign = 'center'
        context.fillText(obj.label, 0, 0)
      }

      if (!forExport && obj.id === selectedObject?.id) {
        context.strokeStyle = '#70d9d0'
        context.lineWidth = 4
        context.strokeRect(-obj.width / 2, -obj.height / 2, obj.width, obj.height)
      }
      context.restore()
    }
    if (!forExport && (snapGuides.x !== undefined || snapGuides.y !== undefined)) {
      context.save()
      context.strokeStyle = '#70d9d0'
      context.lineWidth = Math.max(2, 2 / Math.max(0.05, zoom))
      context.setLineDash([Math.max(8, 10 / Math.max(0.05, zoom)), Math.max(6, 6 / Math.max(0.05, zoom))])
      if (snapGuides.x !== undefined) {
        context.beginPath()
        context.moveTo(snapGuides.x, 0)
        context.lineTo(snapGuides.x, logicalHeight)
        context.stroke()
      }
      if (snapGuides.y !== undefined) {
        context.beginPath()
        context.moveTo(0, snapGuides.y)
        context.lineTo(logicalWidth, snapGuides.y)
        context.stroke()
      }
      context.restore()
    }
    void imageTick
  }

  function placeSentScreen(item: SentPixelMapPayload, dropCoords?: { x: number; y: number }) {
    const count = objects.length
    const offset = (count * 60) % 360
    const w = Math.max(32, item.widthPx)
    const h = Math.max(32, item.heightPx)
    const x = dropCoords
      ? Math.max(0, Math.min(Math.round(dropCoords.x - w / 2), Math.max(0, logicalWidth - w)))
      : Math.max(0, Math.min(80 + offset, Math.max(0, logicalWidth - w)))
    const y = dropCoords
      ? Math.max(0, Math.min(Math.round(dropCoords.y - h / 2), Math.max(0, logicalHeight - h)))
      : Math.max(0, Math.min(80 + offset, Math.max(0, logicalHeight - h)))

    const nextObj = createCanvasMapObject({
      id: 'obj-' + item.id + '-' + Date.now(),
      sourceId: item.id,
      label: item.label,
      columns: item.columns,
      rows: item.rows,
      width: w,
      height: h,
      x,
      y,
      disabledPanels: item.disabledPanels,
      imageDataUrl: item.dataUrl,
    })
    setObjects((current) => [...current, nextObj])
    setSelectedId(nextObj.id)
  }

  function removeSentScreen(id: string) {
    setObjects((current) => current.filter((obj) => obj.sourceId !== id))
    onSentPixelMapsChange?.(sentPixelMaps.filter((item) => item.id !== id))
  }

  function commitRenameSentScreen(id: string) {
    const trimmed = renameDraft.trim()
    setRenamingId(null)
    if (!trimmed) return
    setObjects((current) => current.map((obj) => (obj.sourceId === id ? { ...obj, label: trimmed } : obj)))
    onSentPixelMapsChange?.(sentPixelMaps.map((item) => (
      item.id === id
        ? {
            ...item,
            label: trimmed,
            ...(item.snapshot ? { snapshot: { ...item.snapshot, screen: { ...item.snapshot.screen, name: trimmed } } } : {}),
          }
        : item
    )))
  }

  function pointerPosition(clientX: number, clientY: number) {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0, y: 0 }
    const rect = canvas.getBoundingClientRect()
    const scaleX = rect.width > 0 ? logicalWidth / rect.width : 1 / zoom
    const scaleY = rect.height > 0 ? logicalHeight / rect.height : 1 / zoom
    return { x: (clientX - rect.left) * scaleX, y: (clientY - rect.top) * scaleY }
  }

  function handlePointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    const point = pointerPosition(event.clientX, event.clientY)
    for (let i = objects.length - 1; i >= 0; i -= 1) {
      const candidate = objects[i]
      if (point.x >= candidate.x && point.x <= candidate.x + candidate.width && point.y >= candidate.y && point.y <= candidate.y + candidate.height) {
        event.currentTarget.setPointerCapture?.(event.pointerId)
        setSelectedId(candidate.id)
        setDragging(true)
        dragOrigin.current = { x: point.x, y: point.y, objectX: candidate.x, objectY: candidate.y, id: candidate.id }
        return
      }
    }
    setSelectedId(null)
  }

  function handlePointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!dragging || !dragOrigin.current) return
    const point = pointerPosition(event.clientX, event.clientY)
    const origin = dragOrigin.current
    const rawX = Math.max(0, origin.objectX + point.x - origin.x)
    const rawY = Math.max(0, origin.objectY + point.y - origin.y)
    const activeTarget = objects.find((item) => item.id === origin.id)
    if (!magnetEnabled || !activeTarget) {
      setSnapGuides({})
      setObjects((current) => current.map((item) => (item.id === origin.id ? moveCanvasMapObject(item, rawX, rawY) : item)))
      return
    }
    const snapped = snapCanvasMapObjectPosition({
      object: activeTarget,
      x: rawX,
      y: rawY,
      others: objects.filter((item) => item.id !== origin.id),
      canvasWidth: logicalWidth,
      canvasHeight: logicalHeight,
      threshold: Math.max(12, Math.round(14 / Math.max(0.05, zoom))),
    })
    setSnapGuides({ x: snapped.guideX, y: snapped.guideY })
    setObjects((current) => current.map((item) => (
      item.id === origin.id ? moveCanvasMapObject(item, snapped.x, snapped.y) : item
    )))
  }

  function handlePointerUp() {
    setDragging(false)
    setSnapGuides({})
    dragOrigin.current = undefined
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault()
    const mapId = event.dataTransfer.getData('text/plain')
    const item = sentPixelMaps.find((entry) => entry.id === mapId)
    if (!item) return
    const pt = pointerPosition(event.clientX, event.clientY)
    placeSentScreen(item, pt)
  }

  function computeFitZoom(viewport: HTMLDivElement): number | null {
    const rect = viewport.getBoundingClientRect()
    const innerW = rect.width > 2 ? rect.width - 2 : viewport.clientWidth
    const innerH = rect.height > 2 ? rect.height - 2 : viewport.clientHeight
    const availableWidth = innerW - 36
    const availableHeight = innerH - 36
    if (availableWidth <= 0 || availableHeight <= 0) return null
    return Math.max(0.05, Math.min(availableWidth / logicalWidth, availableHeight / logicalHeight))
  }

  function fit() {
    setAutoFit(true)
    const viewport = viewportRef.current
    if (!viewport) return
    viewport.scrollLeft = 0
    viewport.scrollTop = 0
    const nextZoom = computeFitZoom(viewport)
    if (nextZoom !== null) setZoom(nextZoom)
  }

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return

    const fitToViewport = () => {
      if (!autoFit) return
      const nextZoom = computeFitZoom(viewport)
      if (nextZoom === null) return
      setZoom((current) => Math.abs(current - nextZoom) > 0.001 ? nextZoom : current)
    }

    fitToViewport()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(fitToViewport)
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [autoFit, logicalWidth, logicalHeight])

  function exportCanvas(format: 'png' | 'jpg') {
    const out = document.createElement('canvas')
    out.width = logicalWidth
    out.height = logicalHeight
    const ctx = out.getContext('2d')
    if (!ctx) return
    renderScene(ctx, 1, 1, true)
    const link = document.createElement('a')
    link.href = out.toDataURL(format === 'jpg' ? 'image/jpeg' : 'image/png', 0.95)
    link.download = `canvas-map-${logicalWidth}x${logicalHeight}.${format}`
    link.click()
  }

  function updateSelected(updater: (current: CanvasMapObject) => CanvasMapObject) {
    if (!selectedObject) return
    setObjects((current) => current.map((item) => (item.id === selectedObject.id ? updater(item) : item)))
  }

  const activeSavedCanvases = savedCanvases ?? localSavedCanvases

  function updateSavedCanvasesList(next: SavedCanvasEntry[]) {
    if (savedCanvases === undefined) {
      setLocalSavedCanvases(next)
      if (projectId) saveSavedCanvases(projectId, next)
    }
    onSavedCanvasesChange?.(next)
  }

  function captureCanvasThumbnail(): string | undefined {
    const thumbCanvas = document.createElement('canvas')
    const maxWidth = 320
    const scale = Math.min(1, maxWidth / Math.max(1, logicalWidth))
    thumbCanvas.width = Math.max(1, Math.round(logicalWidth * scale))
    thumbCanvas.height = Math.max(1, Math.round(logicalHeight * scale))
    const ctx = thumbCanvas.getContext('2d')
    if (!ctx) return undefined
    renderScene(ctx, thumbCanvas.width / logicalWidth, thumbCanvas.height / logicalHeight, true)
    try {
      return thumbCanvas.toDataURL('image/png')
    } catch {
      return undefined
    }
  }

  function deriveDefaultCanvasName(): string {
    const uniqueLabels = [...new Set(objects.map((obj) => obj.label.trim()).filter(Boolean))]
    if (uniqueLabels.length > 0) {
      const head = uniqueLabels.slice(0, 2).join(' + ')
      return uniqueLabels.length > 2 ? `${head} +${uniqueLabels.length - 2}` : head
    }
    return `Canvas ${activeSavedCanvases.length + 1}`
  }

  function buildUniqueCanvasName(base: string, existing: SavedCanvasEntry[]): string {
    const used = new Set(existing.map((entry) => entry.name.toLowerCase()))
    if (!used.has(base.toLowerCase())) return base
    let counter = 2
    while (used.has(`${base} (${counter})`.toLowerCase())) counter += 1
    return `${base} (${counter})`
  }

  function handleSaveCurrentCanvas() {
    const baseName = canvasName.trim() || deriveDefaultCanvasName()
    const resolvedName = buildUniqueCanvasName(baseName, activeSavedCanvases)
    const now = Date.now()
    const entry: SavedCanvasEntry = {
      id: 'canvas-' + now + '-' + Math.random().toString(36).slice(2, 6),
      name: resolvedName,
      logicalWidth,
      logicalHeight,
      canvasBgColor,
      magnetEnabled,
      objects: structuredClone(objects),
      thumbnailUrl: captureCanvasThumbnail(),
      createdAt: now,
      updatedAt: now,
    }
    setActiveSavedCanvasId(entry.id)
    setSavedStatusMessage(`Saved "${entry.name}"`)
    updateSavedCanvasesList([entry, ...activeSavedCanvases])
  }

  function handleLoadSavedCanvas(entry: SavedCanvasEntry) {
    const sentById = new Map(sentPixelMaps.map((item) => [item.id, item]))
    const restoredObjects = entry.objects.map((obj) => {
      const match = obj.sourceId ? sentById.get(obj.sourceId) : undefined
      return {
        ...structuredClone(obj),
        ...(match?.dataUrl && !obj.imageDataUrl ? { imageDataUrl: match.dataUrl } : {}),
      }
    })
    setLogicalWidth(entry.logicalWidth)
    setLogicalHeight(entry.logicalHeight)
    setCanvasBgColor(entry.canvasBgColor)
    setMagnetEnabled(entry.magnetEnabled)
    setCanvasName(entry.name)
    setObjects(restoredObjects)
    setSelectedId(restoredObjects[0]?.id ?? null)
    setActiveSavedCanvasId(entry.id)
    setAutoFit(true)
    setSavedStatusMessage(`Loaded "${entry.name}"`)
  }

  function handleSaveToSavedCanvas(id: string) {
    const existing = activeSavedCanvases.find((entry) => entry.id === id)
    if (!existing) return
    const nextName = existing.id === activeSavedCanvasId && canvasName.trim() ? canvasName.trim() : existing.name
    const updated: SavedCanvasEntry = {
      ...existing,
      name: nextName,
      logicalWidth,
      logicalHeight,
      canvasBgColor,
      magnetEnabled,
      objects: structuredClone(objects),
      thumbnailUrl: captureCanvasThumbnail(),
      updatedAt: Date.now(),
    }
    setActiveSavedCanvasId(id)
    setSavedStatusMessage(`Saved updates to "${updated.name}"`)
    updateSavedCanvasesList(activeSavedCanvases.map((entry) => (entry.id === id ? updated : entry)))
  }

  function handleRenameSavedCanvas(id: string, nextName: string) {
    const trimmed = nextName.trim()
    if (!trimmed) return
    if (activeSavedCanvasId === id) setCanvasName(trimmed)
    updateSavedCanvasesList(activeSavedCanvases.map((entry) => (
      entry.id === id ? { ...entry, name: trimmed, updatedAt: Date.now() } : entry
    )))
  }

  function handleDeleteSavedCanvas(id: string) {
    if (activeSavedCanvasId === id) setActiveSavedCanvasId(null)
    updateSavedCanvasesList(activeSavedCanvases.filter((entry) => entry.id !== id))
  }

  function handleClearSavedCanvases() {
    setActiveSavedCanvasId(null)
    setSavedStatusMessage(undefined)
    updateSavedCanvasesList([])
  }

  function handleImportSavedCanvases(imported: SavedCanvasEntry[]) {
    const existingIds = new Set(activeSavedCanvases.map((entry) => entry.id))
    const merged = [...activeSavedCanvases, ...imported.filter((entry) => !existingIds.has(entry.id))]
    updateSavedCanvasesList(merged)
  }

  return (
    <>
    <div className="canvas-map-workspace">
      <aside className="canvas-map-sidebar" aria-label="Canvas settings and Imported PixelMap List">
        <section className="canvas-sidebar-card">
          <p className="app-kicker">Canvas Settings</p>
          <label>
            Canvas name
            <input
              type="text"
              aria-label="Canvas name"
              placeholder="Auto from placed screens"
              value={canvasName}
              onChange={(event) => setCanvasName(event.target.value)}
            />
          </label>
          <div className="style-two-col">
            <label>Width (px)<CommittedNumberInput value={logicalWidth} min={100} ariaLabel="Canvas width (px)" onCommit={setLogicalWidth} /></label>
            <label>Height (px)<CommittedNumberInput value={logicalHeight} min={100} ariaLabel="Canvas height (px)" onCommit={setLogicalHeight} /></label>
          </div>
          <label>Background<input type="color" value={canvasBgColor} onChange={(event) => setCanvasBgColor(event.target.value)} /></label>
        </section>

        <section className="canvas-sidebar-card" aria-label="Imported PixelMap List">
          <div className="sent-screens-title-row">
            <h3>Imported PixelMap List</h3>
            <span className="sent-count-badge">{sentPixelMaps.length}</span>
          </div>
          {sentPixelMaps.length === 0 ? (
            <p className="sent-gallery-empty">No maps imported yet. Click &quot;Send to Canvas&quot; in PixelMap.</p>
          ) : (
            <div className="imported-maps-list" role="list">
              {sentPixelMaps.map((item) => {
                const thumb = item.thumbnailUrl || item.dataUrl
                return (
                  <article
                    key={item.id}
                    role="listitem"
                    className="imported-map-item"
                    draggable
                    title="Drag onto canvas or double-click to place"
                    onDragStart={(event) => {
                      event.dataTransfer.setData('text/plain', item.id)
                      event.dataTransfer.effectAllowed = 'copy'
                    }}
                    onDoubleClick={() => placeSentScreen(item)}
                  >
                    <div className="imported-map-thumb">
                      {thumb ? <img src={thumb} alt={item.label} /> : <span>{item.columns}×{item.rows}</span>}
                    </div>
                    <div className="imported-map-info">
                      {renamingId === item.id ? (
                        <input
                          type="text"
                          aria-label={`Rename imported ${item.label}`}
                          value={renameDraft}
                          onChange={(event) => setRenameDraft(event.target.value)}
                          onBlur={() => commitRenameSentScreen(item.id)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') commitRenameSentScreen(item.id)
                            if (event.key === 'Escape') setRenamingId(null)
                          }}
                          autoFocus
                        />
                      ) : (
                        <strong>{item.label}</strong>
                      )}
                      <small>{item.widthPx}×{item.heightPx}px · {item.columns}×{item.rows}</small>
                    </div>
                    <div className="imported-map-actions">
                      <button type="button" className="sent-btn-primary" onClick={() => placeSentScreen(item)}>Place</button>
                      <button type="button" className="sent-btn-secondary" onClick={() => { setRenamingId(item.id); setRenameDraft(item.label) }}>Rename</button>
                      <button type="button" className="sent-btn-danger" aria-label={`Delete imported ${item.label}`} onClick={() => removeSentScreen(item.id)}>Delete</button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      </aside>

      <section className="canvas-map-editor" aria-label="CanvasMap composition editor">
        <div className="canvas-editor-toolbar">
          <button type="button" onClick={() => { setAutoFit(false); setZoom((value) => Math.min(2, value * 1.2)) }}>+</button>
          <button type="button" onClick={() => { setAutoFit(false); setZoom((value) => Math.max(0.05, value / 1.2)) }}>−</button>
          <button type="button" onClick={fit}>Fit screen</button>
          <button type="button" onClick={() => { setAutoFit(false); setZoom(1) }}>1:1</button>
          <button
            type="button"
            className={magnetEnabled ? 'toggle-pill is-on' : 'toggle-pill'}
            aria-pressed={magnetEnabled}
            title="Enable or disable magnetic alignment snapping when arranging screens"
            onClick={() => setMagnetEnabled((current) => !current)}
          >
            Magnet: {magnetEnabled ? 'On' : 'Off'}
          </button>
          {selectedObject && (
            <>
              <button type="button" onClick={() => updateSelected((cur) => resizeCanvasMapObject(cur, cur.width * 1.1, cur.height * 1.1))}>Resize +</button>
              <button type="button" onClick={() => updateSelected((cur) => resizeCanvasMapObject(cur, cur.width * 0.9, cur.height * 0.9))}>Resize −</button>
              <button type="button" onClick={() => updateSelected((cur) => resetCanvasMapObjectSize(cur))}>Original size</button>
              <button type="button" onClick={() => { setObjects((current) => current.filter((item) => item.id !== selectedObject.id)); setSelectedId(null) }}>Remove</button>
            </>
          )}
          <button
            type="button"
            className="canvas-save-btn"
            title="Save current canvas layout into Saved Canvases"
            onClick={handleSaveCurrentCanvas}
          >
            Save canvas
          </button>
          <div className="canvas-export-group">
            <button type="button" onClick={() => exportCanvas('png')}>PNG</button>
            <button type="button" onClick={() => exportCanvas('jpg')}>JPG</button>
          </div>
          <span>{Math.round(zoom * 100)}%</span>
        </div>

        <div
          className="canvas-map-editor-viewport"
          ref={viewportRef}
          onDragOver={(event) => event.preventDefault()}
          onDrop={handleDrop}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            aria-label="CanvasMap; drag the LED screen to position it"
          />
        </div>

        {selectedObject ? (
          <div className="canvas-object-inspector">
            <strong>{selectedObject.label}</strong>
            <span>{selectedObject.columns} × {selectedObject.rows} cabinets</span>
            <label>X<CommittedNumberInput value={selectedObject.x} min={0} ariaLabel="Selected screen X" onCommit={(nextX) => updateSelected((cur) => moveCanvasMapObject(cur, nextX, cur.y))} /></label>
            <label>Y<CommittedNumberInput value={selectedObject.y} min={0} ariaLabel="Selected screen Y" onCommit={(nextY) => updateSelected((cur) => moveCanvasMapObject(cur, cur.x, nextY))} /></label>
            <label>W<CommittedNumberInput value={selectedObject.width} min={32} ariaLabel="Selected screen W" onCommit={(nextW) => updateSelected((cur) => resizeCanvasMapObject(cur, nextW, cur.height))} /></label>
            <label>H<CommittedNumberInput value={selectedObject.height} min={32} ariaLabel="Selected screen H" onCommit={(nextH) => updateSelected((cur) => resizeCanvasMapObject(cur, cur.width, nextH))} /></label>
          </div>
        ) : (
          <div className="canvas-object-inspector">
            <span>{objects.length} {objects.length === 1 ? 'screen' : 'screens'} on canvas · Click a screen to select or Place from the Imported PixelMap List.</span>
          </div>
        )}
        <p className="pixel-map-canvas-help">Drag screens from the Imported PixelMap List onto the canvas or click Place to arrange multiple LED walls together.</p>
      </section>
    </div>

    <SavedCanvasesGallery
      items={activeSavedCanvases}
      activeId={activeSavedCanvasId}
      statusMessage={savedStatusMessage}
      onSaveCurrent={handleSaveCurrentCanvas}
      onLoad={handleLoadSavedCanvas}
      onSaveToItem={handleSaveToSavedCanvas}
      onRenameItem={handleRenameSavedCanvas}
      onDeleteItem={handleDeleteSavedCanvas}
      onClearAll={handleClearSavedCanvases}
      onImportList={handleImportSavedCanvases}
    />
    </>
  )
}
