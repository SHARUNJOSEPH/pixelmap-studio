import { useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from 'react'
import { buildPixelMapCanvasModel } from './pixel-map-canvas-model'
import {
  appendOrthogonalTilePath,
  collapseTilePathToLines,
  createDefaultAppearance,
  expandSelectionGridKeys,
  formatUnitValue,
  metersToUnit,
  renderOutlineOnlyCanvas,
  renderPixelMapBaseCanvas,
  renderPixelMapOverlayCanvas,
  type DrawnLine,
  type GridCellCoord,
  type LengthUnit,
  type PixelMapAppearance,
  type SelectionGrid,
} from './pixel-map-appearance'
import type { MergedPanelSpan } from '../../domain/project/project-commands'
import { getTileSelectionActions, resolveTileAt, resolveTilesFromKeys } from './tile-layout'
import type { DrawingToolSettings } from './PixelMapStylePanel'
import type { SentPixelMapPayload } from './sent-screens-store'

export type { SentPixelMapPayload } from './sent-screens-store'

type PixelMapCanvasProps = {
  columns: number
  rows: number
  panelPixelWidth: number
  panelPixelHeight: number
  pattern: 'row-major' | 'serpentine-row'
  disabledPanels: string[]
  onTogglePanel: (key: string) => void
  appearance?: PixelMapAppearance
  specLines?: string[]
  canvasInfoText?: string
  exportName?: string
  lines?: DrawnLine[]
  onAddLine?: (line: DrawnLine) => void
  onAddLines?: (lines: DrawnLine[]) => void
  onPreviewLineChange?: (line: DrawnLine | null) => void
  onPreviewLinesChange?: (lines: DrawnLine[]) => void
  onCanvasClickCell?: (cell: { col: number; row: number; x: number; y: number }) => void
  onArrowStep?: (dx: number, dy: number) => void
  onStepBack?: () => void
  activeCursor?: { col: number; row: number; color?: string } | null
  previewHasConflict?: boolean
  drawing?: DrawingToolSettings
  selection?: SelectionGrid | null
  onSelectionChange?: (selection: SelectionGrid | null) => void
  selectedPanels?: string[]
  onSelectedPanelsChange?: (keys: string[]) => void
  onEnablePanels?: (keys: string[]) => void
  onDisablePanels?: (keys: string[]) => void
  mergedPanels?: MergedPanelSpan[]
  cabinetWidthM?: number
  cabinetHeightM?: number
  unit?: LengthUnit
  onMergeTiles?: (pairs: Array<[string, string]>, orientation: 'vertical' | 'horizontal', keepSelection?: boolean) => void
  onSplitTiles?: (keys: string[], keepSelection?: boolean) => void
  onSendToCanvas?: (payload: SentPixelMapPayload) => void
  captureRef?: MutableRefObject<(() => SentPixelMapPayload | null) | null>
  actionLabel?: string
  statusSavedText?: string
  sectionAriaLabel?: string
  canvasAriaLabel?: string
  hideTileActions?: boolean
  customSelectionBanner?: ReactNode
}

const defaultDrawing: DrawingToolSettings = { drawMode: false, color: '#ff0000', width: 5, arrowStart: false, arrowEnd: true }

export function PixelMapCanvas({
  columns,
  rows,
  panelPixelWidth,
  panelPixelHeight,
  pattern,
  disabledPanels,
  onTogglePanel,
  appearance,
  specLines,
  canvasInfoText,
  exportName,
  lines = [],
  onAddLine,
  onAddLines,
  onPreviewLineChange,
  onPreviewLinesChange,
  onCanvasClickCell,
  onArrowStep,
  onStepBack,
  activeCursor = null,
  previewHasConflict = false,
  drawing = defaultDrawing,
  selection = null,
  onSelectionChange,
  selectedPanels,
  onSelectedPanelsChange,
  onEnablePanels,
  onDisablePanels,
  mergedPanels = [],
  cabinetWidthM = 0.5,
  cabinetHeightM = 0.5,
  unit = 'meter',
  onMergeTiles,
  onSplitTiles,
  onSendToCanvas,
  captureRef,
  actionLabel = 'Send to Canvas',
  statusSavedText = 'Sent to CanvasMap',
  sectionAriaLabel = 'PixelMap canvas editor',
  canvasAriaLabel = 'Cabinet map; click a cabinet to enable or disable it',
  hideTileActions = false,
  customSelectionBanner,
}: PixelMapCanvasProps) {
  const baseCanvasRef = useRef<HTMLCanvasElement>(null)
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)
  const [autoFit, setAutoFit] = useState(true)
  const [hoveredCell, setHoveredCell] = useState<{ row: number; col: number } | null>(null)
  const [previewLines, setPreviewLines] = useState<DrawnLine[]>([])
  const [dragSelection, setDragSelection] = useState<SelectionGrid | null>(null)
  const [localSelectedPanels, setLocalSelectedPanels] = useState<string[]>([])
  const [statusMessage, setStatusMessage] = useState<string | undefined>()
  const dragStartRef = useRef<{ x: number; y: number; row: number; col: number; clientX: number; clientY: number } | null>(null)
  const dragPathRef = useRef<GridCellCoord[]>([])
  const activeSelectedPanels = selectedPanels ?? localSelectedPanels

  function updatePreviewLines(next: DrawnLine[]) {
    setPreviewLines(next)
    onPreviewLinesChange?.(next)
    onPreviewLineChange?.(next[0] ?? null)
  }

  function updateSelectedPanels(nextKeys: string[]) {
    if (selectedPanels === undefined) setLocalSelectedPanels(nextKeys)
    onSelectedPanelsChange?.(nextKeys)
  }

  const activeAppearance = useMemo(() => appearance ?? createDefaultAppearance(), [appearance])
  const model = useMemo(
    () => buildPixelMapCanvasModel({ columns, rows, panelPixelWidth, panelPixelHeight, pattern, disabledPanels, mergedPanels }),
    [columns, rows, panelPixelWidth, panelPixelHeight, pattern, disabledPanels, mergedPanels],
  )
  const selectionActions = useMemo(
    () => getTileSelectionActions(activeSelectedPanels, model.columns, model.rows, mergedPanels),
    [activeSelectedPanels, model.columns, model.rows, mergedPanels],
  )
  const baseSizeLabel = `${formatUnitValue(metersToUnit(cabinetWidthM, unit))}×${formatUnitValue(metersToUnit(cabinetHeightM, unit))}`
  const verticalSizeLabel = `${formatUnitValue(metersToUnit(cabinetWidthM, unit))}×${formatUnitValue(metersToUnit(cabinetHeightM * 2, unit))}`
  const horizontalSizeLabel = `${formatUnitValue(metersToUnit(cabinetWidthM * 2, unit))}×${formatUnitValue(metersToUnit(cabinetHeightM, unit))}`
  const singleSelectedTile = activeSelectedPanels.length === 1
    ? resolveTilesFromKeys(activeSelectedPanels, model.columns, model.rows, mergedPanels)[0]
    : undefined
  const singleTileSizeLabel = singleSelectedTile
    ? singleSelectedTile.colSpan === 2
      ? horizontalSizeLabel
      : singleSelectedTile.rowSpan === 2
        ? verticalSizeLabel
        : baseSizeLabel
    : undefined

  useEffect(() => {
    if (!autoFit) return
    const viewport = viewportRef.current
    if (!viewport) return
    const syncFit = () => {
      if (viewport.clientWidth <= 32 || viewport.clientHeight <= 32) return
      setZoom(Math.max(0.05, Math.min((viewport.clientWidth - 32) / model.widthPixels, (viewport.clientHeight - 32) / model.heightPixels)))
    }
    syncFit()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(syncFit)
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [autoFit, model.widthPixels, model.heightPixels])

  useEffect(() => {
    const canvas = baseCanvasRef.current
    if (!canvas) return
    canvas.width = model.widthPixels
    canvas.height = model.heightPixels
    const ctx = canvas.getContext('2d', { alpha: true, willReadFrequently: true })
    if (!ctx) return
    renderPixelMapBaseCanvas(ctx, model, activeAppearance, specLines ?? [])
  }, [model, activeAppearance, specLines])

  useEffect(() => {
    const overlay = overlayCanvasRef.current
    if (!overlay) return
    overlay.width = model.widthPixels
    overlay.height = model.heightPixels
    const ctx = overlay.getContext('2d', { alpha: true })
    if (!ctx) return
    renderPixelMapOverlayCanvas(
      ctx,
      model.widthPixels,
      model.heightPixels,
      lines,
      previewLines.length > 0
        ? (previewHasConflict ? previewLines.map((line) => ({ ...line, color: '#ef4444', dashed: true })) : previewLines)
        : null,
      dragSelection ?? selection,
      model.panelWidthPixels,
      model.panelHeightPixels,
      hoveredCell,
      activeSelectedPanels,
      mergedPanels,
      activeCursor,
    )
  }, [model, lines, previewLines, previewHasConflict, dragSelection, selection, hoveredCell, activeSelectedPanels, mergedPanels, activeCursor])

  function fitToScreen() {
    setAutoFit(true)
    const viewport = viewportRef.current
    if (!viewport || viewport.clientWidth <= 32 || viewport.clientHeight <= 32) return
    setZoom(Math.max(0.05, Math.min((viewport.clientWidth - 32) / model.widthPixels, (viewport.clientHeight - 32) / model.heightPixels)))
  }

  function toCanvasCoords(clientX: number, clientY: number, rect: DOMRect) {
    const x = Math.max(0, Math.min(model.widthPixels - 1, (clientX - rect.left) / zoom))
    const y = Math.max(0, Math.min(model.heightPixels - 1, (clientY - rect.top) / zoom))
    const col = Math.max(0, Math.min(model.columns - 1, Math.floor(x / model.panelWidthPixels)))
    const row = Math.max(0, Math.min(model.rows - 1, Math.floor(y / model.panelHeightPixels)))
    const snappedX = col * model.panelWidthPixels + model.panelWidthPixels / 2
    const snappedY = row * model.panelHeightPixels + model.panelHeightPixels / 2
    return { x, y, row, col, snappedX, snappedY }
  }

  function handlePointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const pt = toCanvasCoords(event.clientX, event.clientY, rect)
    dragStartRef.current = { x: pt.snappedX, y: pt.snappedY, row: pt.row, col: pt.col, clientX: event.clientX, clientY: event.clientY }
    if (drawing.drawMode) {
      if (typeof event.currentTarget.focus === 'function') {
        event.currentTarget.focus({ preventScroll: true })
      }
      const startTile = resolveTileAt(pt.col, pt.row, mergedPanels)
      const initialPath: GridCellCoord[] = [{ col: startTile.col, row: startTile.row }]
      dragPathRef.current = initialPath
      updatePreviewLines(collapseTilePathToLines({
        path: initialPath,
        panelPxWidth: model.panelWidthPixels,
        panelPxHeight: model.panelHeightPixels,
        mergedPanels,
        color: drawing.color,
        width: drawing.width,
        arrowStart: drawing.arrowStart,
        arrowEnd: drawing.arrowEnd,
      }))
    }
  }

  function handlePointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const pt = toCanvasCoords(event.clientX, event.clientY, rect)
    setHoveredCell({ row: pt.row, col: pt.col })
    const start = dragStartRef.current
    if (!start) return
    const dist = Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY)
    if (dist < 6 && dragPathRef.current.length <= 1) return
    if (drawing.drawMode) {
      const nextPath = appendOrthogonalTilePath(dragPathRef.current, { col: pt.col, row: pt.row }, mergedPanels)
      dragPathRef.current = nextPath
      updatePreviewLines(collapseTilePathToLines({
        path: nextPath,
        panelPxWidth: model.panelWidthPixels,
        panelPxHeight: model.panelHeightPixels,
        mergedPanels,
        color: drawing.color,
        width: drawing.width,
        arrowStart: drawing.arrowStart,
        arrowEnd: drawing.arrowEnd,
      }))
    } else {
      setDragSelection({
        startRow: Math.min(start.row, pt.row),
        endRow: Math.max(start.row, pt.row),
        startCol: Math.min(start.col, pt.col),
        endCol: Math.max(start.col, pt.col),
      })
    }
  }

  function handlePointerUp(event: React.PointerEvent<HTMLCanvasElement>) {
    const start = dragStartRef.current
    const currentPath = dragPathRef.current
    dragStartRef.current = null
    dragPathRef.current = []
    if (!start) return
    const rect = event.currentTarget.getBoundingClientRect()
    const pt = toCanvasCoords(event.clientX, event.clientY, rect)
    const dist = Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY)

    if (drawing.drawMode) {
      if (currentPath.length >= 2 || (dist >= 6 && (pt.col !== start.col || pt.row !== start.row))) {
        const finalPath = currentPath.length >= 2
          ? currentPath
          : appendOrthogonalTilePath([{ col: start.col, row: start.row }], { col: pt.col, row: pt.row }, mergedPanels)
        const builtLines = collapseTilePathToLines({
          path: finalPath,
          panelPxWidth: model.panelWidthPixels,
          panelPxHeight: model.panelHeightPixels,
          mergedPanels,
          color: drawing.color,
          width: drawing.width,
          arrowStart: drawing.arrowStart,
          arrowEnd: drawing.arrowEnd,
        })
        if (builtLines.length > 0) {
          if (onAddLines) onAddLines(builtLines)
          else for (const line of builtLines) onAddLine?.(line)
        }
      } else if (dist < 6 && onCanvasClickCell) {
        const tile = resolveTileAt(pt.col, pt.row, mergedPanels)
        onCanvasClickCell({ col: tile.col, row: tile.row, x: pt.snappedX, y: pt.snappedY })
      }
      updatePreviewLines([])
      return
    }

    if (dist < 6) {
      const key = resolveTileAt(pt.col, pt.row, mergedPanels).key
      if (event.ctrlKey || event.metaKey) {
        const exists = activeSelectedPanels.includes(key)
        const next = exists ? activeSelectedPanels.filter((item) => item !== key) : [...activeSelectedPanels, key]
        updateSelectedPanels(next)
      } else {
        updateSelectedPanels([key])
      }
      onSelectionChange?.(null)
      setDragSelection(null)
      return
    }

    const box: SelectionGrid = {
      startRow: Math.min(start.row, pt.row),
      endRow: Math.max(start.row, pt.row),
      startCol: Math.min(start.col, pt.col),
      endCol: Math.max(start.col, pt.col),
    }
    const resolvedKeys = resolveTilesFromKeys(expandSelectionGridKeys(box), model.columns, model.rows, mergedPanels).map((tile) => tile.key)
    if (event.ctrlKey || event.metaKey) {
      updateSelectedPanels([...new Set([...activeSelectedPanels, ...resolvedKeys])])
    } else {
      updateSelectedPanels(resolvedKeys)
    }
    onSelectionChange?.(box)
    setDragSelection(null)
  }

  function handleDoubleClick(event: React.MouseEvent<HTMLCanvasElement>) {
    if (drawing.drawMode || hideTileActions) return
    const rect = event.currentTarget.getBoundingClientRect()
    const pt = toCanvasCoords(event.clientX, event.clientY, rect)
    onTogglePanel(resolveTileAt(pt.col, pt.row, mergedPanels).key)
  }

  function clearSelection() {
    updateSelectedPanels([])
    onSelectionChange?.(null)
    setDragSelection(null)
  }

  function applySelectedEnabledState(enable: boolean, keepSelection = false) {
    if (enable) {
      if (onEnablePanels) {
        onEnablePanels(activeSelectedPanels)
      } else {
        const disabled = new Set(disabledPanels)
        for (const item of activeSelectedPanels) if (disabled.has(item)) onTogglePanel(item)
      }
    } else if (onDisablePanels) {
      onDisablePanels(activeSelectedPanels)
    } else {
      const disabled = new Set(disabledPanels)
      for (const item of activeSelectedPanels) if (!disabled.has(item)) onTogglePanel(item)
    }
    if (!keepSelection) clearSelection()
  }

  useEffect(() => {
    if (hideTileActions || drawing.drawMode || activeSelectedPanels.length === 0) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target) {
        const tag = target.tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) return
      }

      const key = event.key.toLowerCase()
      if (key === 'escape') {
        event.preventDefault()
        clearSelection()
        return
      }

      if (key === 'd') {
        event.preventDefault()
        const disabled = new Set(disabledPanels)
        const allSelectedDisabled = activeSelectedPanels.every((item) => disabled.has(item))
        applySelectedEnabledState(allSelectedDisabled, true)
        return
      }

      if (key === 'm') {
        const { verticalPairs, horizontalPairs, splitKeys } = selectionActions
        const hasMergePairs = verticalPairs.length > 0 || horizontalPairs.length > 0
        if (splitKeys.length > 0 && (!hasMergePairs || splitKeys.length >= Math.max(verticalPairs.length, horizontalPairs.length))) {
          if (onSplitTiles) {
            event.preventDefault()
            onSplitTiles(splitKeys, true)
          }
          return
        }
        if (hasMergePairs && onMergeTiles) {
          event.preventDefault()
          const orientation = horizontalPairs.length > verticalPairs.length ? 'horizontal' : 'vertical'
          const pairs = orientation === 'horizontal' ? horizontalPairs : verticalPairs
          onMergeTiles(pairs, orientation, true)
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  })

  function handleEnableSelected() {
    applySelectedEnabledState(true, false)
  }

  function handleDisableSelected() {
    applySelectedEnabledState(false, false)
  }

  function downloadDataUrl(dataUrl: string, filename: string) {
    const link = document.createElement('a')
    link.href = dataUrl
    link.download = filename
    link.click()
  }

  function exportCombined(format: 'png' | 'jpg') {
    const base = baseCanvasRef.current
    const overlay = overlayCanvasRef.current
    if (!base) return
    const out = document.createElement('canvas')
    out.width = model.widthPixels
    out.height = model.heightPixels
    const ctx = out.getContext('2d', { alpha: true })
    if (!ctx) return
    if (format === 'jpg') {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, out.width, out.height)
    }
    ctx.drawImage(base, 0, 0)
    if (overlay) {
      // Export lines without temporary hover/selection highlight
      const cleanOverlay = document.createElement('canvas')
      cleanOverlay.width = model.widthPixels
      cleanOverlay.height = model.heightPixels
      const octx = cleanOverlay.getContext('2d', { alpha: true })
      if (octx) {
        renderPixelMapOverlayCanvas(octx, model.widthPixels, model.heightPixels, lines, null, null, model.panelWidthPixels, model.panelHeightPixels, null)
        ctx.drawImage(cleanOverlay, 0, 0)
      }
    }
    const baseName = (exportName?.trim() || `${model.widthPixels}x${model.heightPixels}px`).replace(/[^a-z0-9-_]+/gi, '-')
    downloadDataUrl(out.toDataURL(format === 'jpg' ? 'image/jpeg' : 'image/png', 0.95), `${baseName}.${format}`)
  }

  function exportOutline() {
    const out = document.createElement('canvas')
    out.width = model.widthPixels
    out.height = model.heightPixels
    const ctx = out.getContext('2d', { alpha: true })
    if (!ctx) return
    renderOutlineOnlyCanvas(ctx, model, activeAppearance.outlineColor, activeAppearance.outlineSize)
    const baseName = (exportName?.trim() || `${model.widthPixels}x${model.heightPixels}px`).replace(/[^a-z0-9-_]+/gi, '-')
    downloadDataUrl(out.toDataURL('image/png'), `${baseName}-outline.png`)
  }

  function captureCanvasPayload(id = 'pm-' + Date.now()): SentPixelMapPayload | null {
    const base = baseCanvasRef.current
    if (!base) return null
    let dataUrl = ''
    let thumbnailUrl = ''
    const out = document.createElement('canvas')
    out.width = model.widthPixels
    out.height = model.heightPixels
    const ctx = out.getContext('2d', { alpha: true })
    if (ctx) {
      ctx.drawImage(base, 0, 0)
      const cleanOverlay = document.createElement('canvas')
      cleanOverlay.width = model.widthPixels
      cleanOverlay.height = model.heightPixels
      const octx = cleanOverlay.getContext('2d', { alpha: true })
      if (octx) {
        renderPixelMapOverlayCanvas(octx, model.widthPixels, model.heightPixels, lines, null, null, model.panelWidthPixels, model.panelHeightPixels, null)
        ctx.drawImage(cleanOverlay, 0, 0)
      }
      dataUrl = out.toDataURL('image/png')
      const thumb = document.createElement('canvas')
      const scaleThumb = Math.min(1, 200 / Math.max(1, out.width))
      thumb.width = Math.max(1, Math.round(out.width * scaleThumb))
      thumb.height = Math.max(1, Math.round(out.height * scaleThumb))
      const tctx = thumb.getContext('2d', { alpha: true })
      if (tctx) {
        tctx.drawImage(out, 0, 0, thumb.width, thumb.height)
        thumbnailUrl = thumb.toDataURL('image/png')
      }
    }
    return {
      id,
      label: exportName?.trim() || `${model.widthPixels}x${model.heightPixels}px`,
      columns: model.columns,
      rows: model.rows,
      widthPx: model.widthPixels,
      heightPx: model.heightPixels,
      disabledPanels: [...disabledPanels],
      dataUrl,
      thumbnailUrl: thumbnailUrl || dataUrl,
      createdAt: Date.now(),
    }
  }

  useEffect(() => {
    if (!captureRef) return
    captureRef.current = () => captureCanvasPayload()
    return () => { captureRef.current = null }
  })

  function handleSendToCanvas() {
    if (!onSendToCanvas) return
    const payload = captureCanvasPayload()
    if (!payload) return
    onSendToCanvas(payload)
    setStatusMessage(statusSavedText)
    setTimeout(() => setStatusMessage(undefined), 2000)
  }

  const displayWidth = Math.max(1, Math.round(model.widthPixels * zoom))
  const displayHeight = Math.max(1, Math.round(model.heightPixels * zoom))

  return (
    <section className="pixel-map-canvas-editor" aria-label={sectionAriaLabel}>
      <div className="canvas-editor-toolbar">
        <button type="button" title="Zoom In" onClick={() => { setAutoFit(false); setZoom((value) => Math.min(8, value * 1.25)) }}>+</button>
        <button type="button" title="Zoom Out" onClick={() => { setAutoFit(false); setZoom((value) => Math.max(0.05, value / 1.25)) }}>−</button>
        <button type="button" onClick={fitToScreen}>Fit screen</button>
        <button type="button" onClick={() => { setAutoFit(false); setZoom(1) }}>1:1</button>
        <div className="canvas-export-group">
          <button type="button" onClick={() => exportCombined('png')}>PNG</button>
          <button type="button" onClick={() => exportCombined('jpg')}>JPEG</button>
          <button type="button" onClick={exportOutline}>Outline</button>
          {onSendToCanvas && <button type="button" className="primary-action canvas-send-btn" onClick={handleSendToCanvas}>{actionLabel}</button>}
        </div>
        <span>{statusMessage ?? `${Math.round(zoom * 100)}%`}</span>
      </div>
      {!hideTileActions && activeSelectedPanels.length > 0 && (
        <div className="canvas-selection-bar" role="region" aria-label="Selected tiles actions">
          <span>
            <strong>{activeSelectedPanels.length}</strong> {activeSelectedPanels.length === 1 ? 'tile' : 'tiles'} selected
            {singleTileSizeLabel ? ` (${singleTileSizeLabel})` : ''}
          </span>
          <div className="canvas-selection-actions">
            <button type="button" className="canvas-enable-btn" title="Enable selected (D)" onClick={handleEnableSelected}>Enable selected</button>
            <button type="button" className="canvas-disable-btn" title="Disable selected (D)" onClick={handleDisableSelected}>Disable selected</button>
            {onMergeTiles && selectionActions.verticalPairs.length > 0 && (
              <button type="button" className="canvas-merge-btn" title="Merge selected vertically (M)" onClick={() => onMergeTiles(selectionActions.verticalPairs, 'vertical')}>
                Merge to {verticalSizeLabel}{selectionActions.verticalPairs.length > 1 ? ` (${selectionActions.verticalPairs.length})` : ''}
              </button>
            )}
            {onMergeTiles && selectionActions.horizontalPairs.length > 0 && (
              <button type="button" className="canvas-merge-btn" title="Merge selected horizontally (M)" onClick={() => onMergeTiles(selectionActions.horizontalPairs, 'horizontal')}>
                Merge to {horizontalSizeLabel}{selectionActions.horizontalPairs.length > 1 ? ` (${selectionActions.horizontalPairs.length})` : ''}
              </button>
            )}
            {onSplitTiles && selectionActions.splitKeys.length > 0 && (
              <button type="button" className="canvas-split-btn" title="Split merged tiles (M)" onClick={() => onSplitTiles(selectionActions.splitKeys)}>
                Split to {baseSizeLabel}{selectionActions.splitKeys.length > 1 ? ` (${selectionActions.splitKeys.length})` : ''}
              </button>
            )}
            <button type="button" onClick={clearSelection}>Clear</button>
          </div>
        </div>
      )}
      {customSelectionBanner}
      <div className="pixel-map-canvas-viewport" ref={viewportRef}>
        <div className="pixel-map-canvas-stack" style={{ width: displayWidth + 'px', height: displayHeight + 'px' }}>
          <canvas ref={baseCanvasRef} style={{ width: displayWidth + 'px', height: displayHeight + 'px' }} />
          <canvas
            ref={overlayCanvasRef}
            className={drawing.drawMode ? 'is-draw-mode' : undefined}
            style={{ width: displayWidth + 'px', height: displayHeight + 'px' }}
            tabIndex={drawing.drawMode && onArrowStep ? 0 : undefined}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onDoubleClick={handleDoubleClick}
            onKeyDown={(event) => {
              if (!drawing.drawMode) return
              if (event.key === 'ArrowRight') { event.preventDefault(); onArrowStep?.(1, 0) }
              else if (event.key === 'ArrowLeft') { event.preventDefault(); onArrowStep?.(-1, 0) }
              else if (event.key === 'ArrowDown') { event.preventDefault(); onArrowStep?.(0, 1) }
              else if (event.key === 'ArrowUp') { event.preventDefault(); onArrowStep?.(0, -1) }
              else if (event.key === 'Backspace') { event.preventDefault(); onStepBack?.() }
            }}
            onPointerLeave={() => { setHoveredCell(null); updatePreviewLines([]); setDragSelection(null); dragStartRef.current = null; dragPathRef.current = [] }}
            aria-label={canvasAriaLabel}
          />
        </div>
      </div>
      <p className="pixel-map-canvas-help">{canvasInfoText ?? 'Click a cabinet to toggle it. Drag across panels to select a region for topology routing.'}</p>
    </section>
  )
}
