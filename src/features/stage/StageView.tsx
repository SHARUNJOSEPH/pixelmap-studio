import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { ProjectScreen } from '../../domain/project/project-commands'
import type { SentPixelMapPayload } from '../pixel-map/sent-screens-store'
import {
  applyUniformScaleChange,
  computeCurveRadiusM,
  createStageScreenFromProjectScreen,
  createStageScreenFromSent,
  DEFAULT_STAGE_ENVIRONMENT,
  DEFAULT_STAGE_SNAP,
  duplicateStageObject,
  getEffectiveDimensionsM,
  getScreenBottomY,
  groundStageObjectToFloor,
  mirrorStageScreenX,
  normalizeStageEnvironment,
  normalizeStageScreenObject,
  setScreenBottomTrim,
  snapStageObjectAdjacent,
  syncStageObjectFromSent,
  type StageAdjacentSide,
  type StageAxisLock,
  type StageCameraPreset,
  type StageCoordinateSpace,
  type StageEnvironmentSettings,
  type StageProjectionMode,
  type StageScreenObject,
  type StageShadingMode,
  type StageSnapSettings,
  type StageTransform,
  type StageTransformMode,
  type StageViewportLayout,
} from '../../domain/stage/stage-3d-model'
import { loadSavedStages, loadStageScene, saveSavedStages, saveStageScene, type SavedStageEntry } from './stage-store'
import { StageViewport3D, type StageViewportHandle } from './StageViewport3D'
import { SavedStagesGallery } from './SavedStagesGallery'
import '../../styles/stage.css'

type Props = { projectId?: string; screen?: ProjectScreen; sentPixelMaps?: SentPixelMapPayload[]; savedStages?: SavedStageEntry[]; onSavedStagesChange?: (items: SavedStageEntry[]) => void; initialStageId?: string | null }

const SNAP_STEPS: Array<{ label: string; value: StageSnapSettings }> = [
  { label: '0.1 m / 5°', value: { enabled: true, moveStepM: 0.1, rotateStepDeg: 5, scaleStep: 0.1 } },
  { label: '0.25 m / 15°', value: { enabled: true, moveStepM: 0.25, rotateStepDeg: 15, scaleStep: 0.25 } },
  { label: '0.5 m / 45°', value: { enabled: true, moveStepM: 0.5, rotateStepDeg: 45, scaleStep: 0.5 } },
  { label: '1 m / 90°', value: { enabled: true, moveStepM: 1, rotateStepDeg: 90, scaleStep: 1 } },
]

const SHADING_OPTIONS: Array<{ value: StageShadingMode; label: string }> = [
  { value: 'rendered', label: 'Rendered' },
  { value: 'solid', label: 'Solid' },
  { value: 'wireframe', label: 'Wireframe' },
]

const TRANSFORM_TOOLS: Array<{ value: StageTransformMode; label: string; key: string }> = [
  { value: 'select', label: 'Select', key: 'Q' },
  { value: 'move', label: 'Move', key: 'G' },
  { value: 'rotate', label: 'Rotate', key: 'R' },
  { value: 'scale', label: 'Scale', key: 'S' },
]

const CAMERA_PRESETS: Array<{ value: StageCameraPreset; label: string }> = [
  { value: 'perspective', label: '3D' },
  { value: 'front', label: 'Front' },
  { value: 'back', label: 'Back' },
  { value: 'left', label: 'Left' },
  { value: 'right', label: 'Right' },
  { value: 'top', label: 'Top' },
  { value: 'audience', label: 'FOH' },
]

type StageNumberInputProps = {
  label: string
  ariaLabel: string
  value: number
  onCommit: (next: number) => void
  step?: number
  min?: number
  max?: number
  disabled?: boolean
  axis?: 'x' | 'y' | 'z'
  suffix?: string
}

function formatNumber(value: number, step: number) {
  const decimals = step >= 1 ? 0 : step >= 0.1 ? 1 : 2
  const factor = 10 ** decimals
  return String(Math.round(value * factor) / factor)
}

function StageNumberInput({ label, ariaLabel, value, onCommit, step = 0.05, min, max, disabled, axis, suffix }: StageNumberInputProps) {
  const [draft, setDraft] = useState(() => formatNumber(value, step))
  const [editing, setEditing] = useState(false)
  const display = editing ? draft : formatNumber(value, step)

  const clamp = useCallback((next: number) => {
    let result = next
    if (typeof min === 'number') result = Math.max(min, result)
    if (typeof max === 'number') result = Math.min(max, result)
    return result
  }, [min, max])

  const commit = (raw: string) => {
    const parsed = Number(raw)
    if (raw.trim() === '' || !Number.isFinite(parsed)) {
      setDraft(formatNumber(value, step))
      setEditing(false)
      return
    }
    const next = clamp(parsed)
    setDraft(formatNumber(next, step))
    setEditing(false)
    if (Math.abs(next - value) > 1e-9) onCommit(next)
  }

  return (
    <label className={`stage-field${axis ? ' is-' + axis : ''}`}>
      <span>{label}</span>
      <input
        className="stage-input"
        type="text"
        inputMode="decimal"
        aria-label={ariaLabel}
        value={suffix ? `${display}` : display}
        disabled={disabled}
        onFocus={() => { setDraft(formatNumber(value, step)); setEditing(true) }}
        onChange={(event) => { setDraft(event.target.value); setEditing(true) }}
        onBlur={(event) => commit(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') { commit(event.currentTarget.value); event.currentTarget.blur() }
          else if (event.key === 'Escape') { setDraft(formatNumber(value, step)); setEditing(false); event.currentTarget.blur() }
        }}
      />
    </label>
  )
}

type StageCardProps = { title: string; children: React.ReactNode; defaultOpen?: boolean; aside?: React.ReactNode }

function StageCard({ title, children, defaultOpen = true, aside }: StageCardProps) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className="stage-card">
      <button type="button" className="stage-card-head" aria-expanded={open} onClick={() => setOpen((current) => !current)}>
        <span>{title}</span>
        <span className="stage-card-caret">{aside}{open ? ' ▾' : ' ▸'}</span>
      </button>
      <div className={open ? 'stage-card-body' : 'stage-card-body is-collapsed'}>{children}</div>
    </section>
  )
}

export function StageView({ projectId, screen, sentPixelMaps = [], savedStages: savedStagesProp, onSavedStagesChange }: Props) {
  const stored = useMemo(() => (projectId ? loadStageScene(projectId, sentPixelMaps) : null), [projectId, sentPixelMaps])
  const [objects, setObjects] = useState<StageScreenObject[]>(() => {
    if (stored?.objects.length) return stored.objects
    if (screen) return [createStageScreenFromProjectScreen(screen)]
    return []
  })
  const [selectedId, setSelectedId] = useState<string | null>(() => stored?.selectedId ?? null)
  const [stageName, setStageName] = useState(stored?.stageName ?? '3D Stage')
  const [mode, setMode] = useState<StageTransformMode>(stored?.transformMode ?? 'select')
  const [space, setSpace] = useState<StageCoordinateSpace>(stored?.coordinateSpace ?? 'world')
  const [axis, setAxis] = useState<StageAxisLock>(stored?.axisLock ?? 'free')
  const [projection, setProjection] = useState<StageProjectionMode>(stored?.projection ?? 'perspective')
  const [layout, setLayout] = useState<StageViewportLayout>(stored?.viewportLayout ?? 'single')
  const [shading, setShading] = useState<StageShadingMode>(stored?.shadingMode ?? 'rendered')
  const [preset, setPreset] = useState<StageCameraPreset>(stored?.cameraPreset ?? 'perspective')
  const [environment, setEnvironment] = useState<StageEnvironmentSettings>(() => normalizeStageEnvironment(stored?.environment ?? DEFAULT_STAGE_ENVIRONMENT))
  const [snapSettings, setSnapSettings] = useState<StageSnapSettings>(() => stored?.snapSettings ?? DEFAULT_STAGE_SNAP)
  const [snapStepLabel, setSnapStepLabel] = useState(() => SNAP_STEPS.find((item) => item.value.moveStepM === (stored?.snapSettings.moveStepM ?? 0.1))?.label ?? '0.1 m / 5°')
  const [savedStages, setSavedStages] = useState<SavedStageEntry[]>(() => savedStagesProp ?? (projectId ? loadSavedStages(projectId) : []))
  const [activeSavedId, setActiveSavedId] = useState<string | null>(null)
  const [statusMessage, setStatusMessage] = useState<string | undefined>()
  const [history, setHistory] = useState<{ past: StageScreenObject[][]; future: StageScreenObject[][] }>({ past: [], future: [] })

  const viewportRef = useRef<StageViewportHandle>(null)
  const objectsRef = useRef(objects)
  const selectedIdRef = useRef(selectedId)
  const modeRef = useRef(mode)
  const historyRef = useRef(history)
  objectsRef.current = objects
  selectedIdRef.current = selectedId
  modeRef.current = mode
  historyRef.current = history

  const selected = objects.find((obj) => obj.id === selectedId)
  const totalPixels = objects.reduce((sum, obj) => sum + obj.columns * obj.rows, 0)
  const totalWidth = objects.reduce((sum, obj) => sum + getEffectiveDimensionsM(obj).widthM, 0)
  const stageTitleId = useId()

  useEffect(() => { if (savedStagesProp) setSavedStages(savedStagesProp) }, [savedStagesProp])

  useEffect(() => {
    if (!projectId) return
    saveStageScene(projectId, {
      objects, selectedId, stageName, activeSavedStageId: activeSavedId,
      knownSentIds: sentPixelMaps.map((item) => item.id),
      cameraPreset: preset, projection, viewportLayout: layout, shadingMode: shading,
      transformMode: mode, coordinateSpace: space, axisLock: axis,
      snapSettings, environment,
    })
  }, [projectId, objects, selectedId, stageName, activeSavedId, sentPixelMaps, preset, projection, layout, shading, mode, space, axis, snapSettings, environment])

  const commit = useCallback((next: StageScreenObject[]) => {
    setHistory((current) => ({ past: [...current.past, structuredClone(objectsRef.current)].slice(-50), future: [] }))
    setObjects(next)
  }, [])

  const update = useCallback((id: string, partial: Partial<StageScreenObject>) => {
    if (objectsRef.current.find((obj) => obj.id === id)?.locked && (partial.position || partial.rotationDeg || partial.scale)) return
    commit(objectsRef.current.map((obj) => (obj.id === id ? { ...obj, ...partial } : obj)))
  }, [commit])

  const remove = useCallback((id?: string | null) => {
    const targetId = id ?? selectedIdRef.current
    if (!targetId) return
    if (objectsRef.current.find((obj) => obj.id === targetId)?.locked) return
    commit(objectsRef.current.filter((obj) => obj.id !== targetId))
    if (targetId === selectedIdRef.current) setSelectedId(null)
  }, [commit])

  const duplicate = useCallback((id?: string | null) => {
    const targetId = id ?? selectedIdRef.current
    const source = objectsRef.current.find((obj) => obj.id === targetId)
    if (!source) return
    const copy = duplicateStageObject(source)
    commit([...objectsRef.current, copy])
    setSelectedId(copy.id)
  }, [commit])

  const undo = useCallback(() => {
    const previous = historyRef.current.past.at(-1)
    if (!previous) return
    setHistory((current) => ({ past: current.past.slice(0, -1), future: [structuredClone(objectsRef.current), ...current.future] }))
    setObjects(structuredClone(previous))
  }, [])

  const redo = useCallback(() => {
    const next = historyRef.current.future[0]
    if (!next) return
    setHistory((current) => ({ past: [...current.past, structuredClone(objectsRef.current)].slice(-50), future: current.future.slice(1) }))
    setObjects(structuredClone(next))
  }, [])

  const addSent = (item: SentPixelMapPayload) => {
    const nextObj = createStageScreenFromSent(item, objectsRef.current.length)
    commit([...objectsRef.current, nextObj])
    setSelectedId(nextObj.id)
  }

  const previewTransform = useCallback((id: string, transform: StageTransform) => {
    setObjects((current) => current.map((obj) => (obj.id === id ? { ...obj, ...transform } : obj)))
  }, [])

  const commitTransform = useCallback((id: string, transform: StageTransform) => {
    if (!objectsRef.current.find((obj) => obj.id === id)) return
    setHistory((current) => ({ past: [...current.past, structuredClone(objectsRef.current)].slice(-50), future: [] }))
    setObjects((current) => current.map((obj) => (obj.id === id ? { ...obj, ...transform } : obj)))
  }, [])

  const persistSaved = useCallback((next: SavedStageEntry[]) => {
    setSavedStages(next)
    onSavedStagesChange?.(next)
    if (projectId) saveSavedStages(projectId, next)
  }, [onSavedStagesChange, projectId])

  const saveCurrent = useCallback(() => {
    const now = Date.now()
    const thumbnailUrl = viewportRef.current?.captureThumbnailDataUrl(320)
    const entry: SavedStageEntry = {
      id: 'stage-' + now + '-' + Math.random().toString(36).slice(2, 6),
      name: stageName.trim() || 'Saved stage',
      objects: structuredClone(objectsRef.current),
      environment, cameraPreset: preset, projection,
      thumbnailUrl, createdAt: now, updatedAt: now,
    }
    setActiveSavedId(entry.id)
    setStatusMessage(`Saved "${entry.name}"`)
    persistSaved([entry, ...savedStages])
  }, [environment, persistSaved, preset, projection, savedStages, stageName])

  const saveToItem = useCallback((id: string) => {
    const thumbnailUrl = viewportRef.current?.captureThumbnailDataUrl(320)
    persistSaved(savedStages.map((entry) => entry.id === id
      ? { ...entry, objects: structuredClone(objectsRef.current), environment, cameraPreset: preset, projection, thumbnailUrl, updatedAt: Date.now() }
      : entry))
    setStatusMessage('Updated saved stage')
  }, [environment, persistSaved, preset, projection, savedStages])

  const loadSaved = (entry: SavedStageEntry) => {
    const restored = entry.objects.map(normalizeStageScreenObject)
    setObjects(restored)
    setStageName(entry.name)
    setEnvironment(normalizeStageEnvironment(entry.environment))
    setPreset(entry.cameraPreset)
    setProjection(entry.projection)
    setSelectedId(restored[0]?.id ?? null)
    setActiveSavedId(entry.id)
    setHistory({ past: [], future: [] })
    setStatusMessage(`Loaded "${entry.name}"`)
  }

  const exportPng = () => {
    const dataUrl = viewportRef.current?.capturePngDataUrl()
    if (!dataUrl) return
    const link = document.createElement('a')
    link.download = 'stage-3d-' + Date.now() + '.png'
    link.href = dataUrl
    link.click()
  }

  const setEnv = <K extends keyof StageEnvironmentSettings>(key: K, value: StageEnvironmentSettings[K]) => setEnvironment((current) => ({ ...current, [key]: value }))

  const toggleSnap = () => setSnapSettings((current) => ({ ...current, enabled: !current.enabled }))

  const applySnapStep = (label: string) => {
    const step = SNAP_STEPS.find((item) => item.label === label)
    if (!step) return
    setSnapStepLabel(label)
    setSnapSettings({ ...step.value, enabled: snapSettings.enabled })
  }

  const nudgeSelection = useCallback((dx: number, dy: number, dz: number) => {
    const id = selectedIdRef.current
    const target = objectsRef.current.find((obj) => obj.id === id)
    if (!target || target.locked) return
    commit(objectsRef.current.map((obj) => obj.id === id
      ? { ...obj, position: [obj.position[0] + dx, obj.position[1] + dy, obj.position[2] + dz] as [number, number, number] }
      : obj))
  }, [commit])

  // ---- keyboard shortcuts (single listener, current values via refs) -----
  const handlersRef = useRef({ undo, redo, duplicate, remove, nudgeSelection })
  handlersRef.current = { undo, redo, duplicate, remove, nudgeSelection }
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) return
      const key = event.key.toLowerCase()
      const isMod = event.ctrlKey || event.metaKey

      if (isMod && event.altKey && key === 'q') { event.preventDefault(); setLayout((value) => (value === 'single' ? 'quad' : 'single')); return }
      if (isMod && key === 'z') { event.preventDefault(); if (event.shiftKey) handlersRef.current.redo(); else handlersRef.current.undo(); return }
      if (isMod && key === 'y') { event.preventDefault(); handlersRef.current.redo(); return }
      if (event.shiftKey && !isMod && key === 'd') { event.preventDefault(); handlersRef.current.duplicate(); return }
      if (key === 'delete' || key === 'backspace') { event.preventDefault(); handlersRef.current.remove(); return }
      if (key === 'escape') {
        if (axis !== 'free') setAxis('free')
        else setSelectedId(null)
        return
      }
      if (key === 'q') { setMode('select'); return }
      if (key === 'g') { setMode('move'); return }
      if (key === 'r') { setMode('rotate'); return }
      if (key === 's') { setMode('scale'); return }
      if (key === 'l') { setSpace((value) => (value === 'world' ? 'local' : 'world')); return }
      if (key === 'm') { toggleSnap(); return }
      if (key === '5') { setProjection((value) => (value === 'perspective' ? 'orthographic' : 'perspective')); return }
      if (key === 'x' || key === 'y' || key === 'z') {
        const axisKey = key as StageAxisLock
        if (modeRef.current === 'move' || modeRef.current === 'rotate' || modeRef.current === 'scale') {
          event.preventDefault()
          setAxis((value) => (value === axisKey ? 'free' : axisKey))
          return
        }
        // Arrow-less nudge using axis keys when no transform tool is active
        if (modeRef.current === 'select') { setAxis((value) => (value === axisKey ? 'free' : axisKey)); return }
      }
      if (key === 'f') { viewportRef.current?.frameSelected(); return }
      if (key === 'home') { event.preventDefault(); viewportRef.current?.frameAll(); return }
      if (key === '0') { setPreset('audience'); return }
      if (key === '1') { setPreset(event.ctrlKey || event.shiftKey ? 'back' : 'front'); return }
      if (key === '3') { setPreset(event.ctrlKey || event.shiftKey ? 'left' : 'right'); return }
      if (key === '7') { setPreset(event.ctrlKey || event.shiftKey ? 'top' : 'top'); return }
      if (key === '2') { setPreset('left'); return }
      if (key === '4') { setPreset('right'); return }
      if (key === '6') { setPreset('back'); return }
      if (key === '8') { setPreset('top'); return }
      if (key === 'arrowleft') { event.preventDefault(); handlersRef.current.nudgeSelection(-0.1, 0, 0); return }
      if (key === 'arrowright') { event.preventDefault(); handlersRef.current.nudgeSelection(0.1, 0, 0); return }
      if (key === 'arrowup') { event.preventDefault(); handlersRef.current.nudgeSelection(0, 0.1, 0); return }
      if (key === 'arrowdown') { event.preventDefault(); handlersRef.current.nudgeSelection(0, -0.1, 0); return }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [axis])

  const renameSaved = (id: string, name: string) => persistSaved(savedStages.map((entry) => (entry.id === id ? { ...entry, name, updatedAt: Date.now() } : entry)))
  const importSaved = (incoming: SavedStageEntry[]) => {
    const ids = new Set(savedStages.map((entry) => entry.id))
    persistSaved([...savedStages, ...incoming.filter((entry) => !ids.has(entry.id))])
  }

  const selectedDims = selected ? getEffectiveDimensionsM(selected) : undefined
  const curveRadius = selected ? computeCurveRadiusM(selectedDims?.widthM ?? selected.widthM, selected.curveDeg) : null
  const locked = selected?.locked ?? false

  const shadingLabel = SHADING_OPTIONS.find((item) => item.value === shading)?.label ?? 'Rendered'

  return (
    <section className="stage-view" aria-labelledby={stageTitleId}>
      <div className="view-heading">
        <div>
          <p className="app-kicker">Stage · 3D Studio</p>
          <h2 id={stageTitleId}>3D Stage Planner</h2>
        </div>
        <div className="stage-status-pills">
          <span className="stage-status-pill"><strong>{objects.length}</strong> screens</span>
          <span className="stage-status-pill"><strong>{totalWidth.toFixed(2)}</strong> m wall</span>
          <span className="stage-status-pill"><strong>{totalPixels.toLocaleString()}</strong> px</span>
          <span className="stage-status-pill">{shadingLabel} · {projection === 'orthographic' ? 'Ortho' : 'Persp'}</span>
        </div>
      </div>

      <div className="stage-toolbar" role="toolbar" aria-label="Stage tools">
        <div className="stage-toolgroup" role="group" aria-label="Transform tool">
          <span className="stage-toolgroup-label">Tool</span>
          {TRANSFORM_TOOLS.map((tool) => (
            <button key={tool.value} type="button" onClick={() => setMode(tool.value)} aria-pressed={mode === tool.value} title={`${tool.label} (${tool.key})`}>
              {tool.label} <span style={{ opacity: 0.55 }}>{tool.key}</span>
            </button>
          ))}
        </div>

        <div className="stage-toolgroup" role="group" aria-label="Coordinate space">
          <button type="button" onClick={() => setSpace('world')} aria-pressed={space === 'world'} title="Global space (World)">World</button>
          <button type="button" onClick={() => setSpace('local')} aria-pressed={space === 'local'} title="Local space (L)">Local</button>
        </div>

        <div className="stage-toolgroup" role="group" aria-label="Axis constraint">
          <span className="stage-toolgroup-label">Axis</span>
          <button type="button" onClick={() => setAxis('free')} aria-pressed={axis === 'free'} title="No axis constraint (Esc)">FREE</button>
          <button type="button" className="axis-x" onClick={() => setAxis('x')} aria-pressed={axis === 'x'} title="Constrain to X">X</button>
          <button type="button" className="axis-y" onClick={() => setAxis('y')} aria-pressed={axis === 'y'} title="Constrain to Y">Y</button>
          <button type="button" className="axis-z" onClick={() => setAxis('z')} aria-pressed={axis === 'z'} title="Constrain to Z">Z</button>
        </div>

        <div className="stage-toolgroup" role="group" aria-label="Precision snapping">
          <button type="button" onClick={toggleSnap} aria-pressed={snapSettings.enabled} title="Toggle snapping (M)">Magnet: {snapSettings.enabled ? 'On' : 'Off'}</button>
          <select aria-label="Snap step" value={snapStepLabel} onChange={(event) => applySnapStep(event.target.value)}>
            {SNAP_STEPS.map((step) => <option key={step.label} value={step.label}>{step.label}</option>)}
          </select>
        </div>

        <div className="stage-toolgroup" role="group" aria-label="Viewport">
          <button type="button" onClick={() => setProjection(projection === 'perspective' ? 'orthographic' : 'perspective')} aria-pressed={projection === 'orthographic'} title="Toggle perspective / orthographic (5)">{projection === 'perspective' ? 'Persp' : 'Ortho'}</button>
          <button type="button" onClick={() => setLayout(layout === 'single' ? 'quad' : 'single')} aria-pressed={layout === 'quad'} title="Single / Quad view (Ctrl+Alt+Q)">{layout === 'single' ? 'Single' : 'Quad'}</button>
          <button type="button" onClick={() => viewportRef.current?.frameSelected()} title="Frame selected (F)">Frame Selected</button>
          <button type="button" onClick={() => viewportRef.current?.frameAll()} title="Frame all (Home)">Frame All</button>
        </div>

        <div className="stage-toolgroup" role="group" aria-label="Camera presets">
          {CAMERA_PRESETS.map((item) => (
            <button key={item.value} type="button" onClick={() => setPreset(item.value)} aria-pressed={preset === item.value}>{item.label}</button>
          ))}
        </div>

        <div className="stage-toolgroup" role="group" aria-label="Shading and extras">
          {SHADING_OPTIONS.map((item) => (
            <button key={item.value} type="button" onClick={() => setShading(item.value)} aria-pressed={shading === item.value}>{item.label}</button>
          ))}
          <button type="button" onClick={() => setEnv('showGrid', !environment.showGrid)} aria-pressed={environment.showGrid}>Grid</button>
          <button type="button" onClick={() => setEnv('showCabinetSeams', !environment.showCabinetSeams)} aria-pressed={environment.showCabinetSeams}>Seams</button>
          <button type="button" onClick={() => setEnv('showStageDeck', !environment.showStageDeck)} aria-pressed={environment.showStageDeck}>Deck</button>
          <button type="button" onClick={() => setEnv('showTrussRig', !environment.showTrussRig)} aria-pressed={environment.showTrussRig}>Truss</button>
          <button type="button" onClick={() => setEnv('showScaleFigure', !environment.showScaleFigure)} aria-pressed={environment.showScaleFigure}>Scale Fig</button>
        </div>

        <div className="stage-toolgroup" role="group" aria-label="History and actions">
          <button type="button" onClick={undo} disabled={!history.past.length}>Undo</button>
          <button type="button" onClick={redo} disabled={!history.future.length}>Redo</button>
          <button type="button" className="stage-save" onClick={saveCurrent}>Save stage</button>
          <button type="button" onClick={exportPng}>PNG</button>
        </div>
      </div>

      <div className="stage-workspace">
        <aside className="stage-dock stage-dock-left" aria-label="Assets and outliner">
          <StageCard title="Imported PixelMaps" aside={<span className="stage-card-caret">{sentPixelMaps.length}</span>}>
            {sentPixelMaps.length === 0 ? (
              <p className="stage-empty">Send screens from PixelMap to place them on Stage.</p>
            ) : (
              <div className="stage-import-list">
                {sentPixelMaps.map((item) => {
                  const onStage = objects.some((obj) => obj.sourceId === item.id)
                  const width = item.widthM ?? item.columns * (item.cabinetWidthM ?? 0.5)
                  const height = item.heightM ?? item.rows * (item.cabinetHeightM ?? 0.5)
                  return (
                    <article key={item.id} className={onStage ? 'stage-import-item is-on-stage' : 'stage-import-item'}>
                      <div className="stage-import-thumb">{item.thumbnailUrl || item.dataUrl ? <img src={item.thumbnailUrl || item.dataUrl} alt={item.label} /> : `${item.columns}×${item.rows}`}</div>
                      <div className="stage-import-info">
                        <strong>{item.label}</strong>
                        <small>{item.columns}×{item.rows} · {width.toFixed(2)}×{height.toFixed(2)} m</small>
                      </div>
                      <div className="stage-import-actions">
                        <button type="button" className="stage-mini-btn is-primary" onClick={() => addSent(item)}>Add to Stage</button>
                        {onStage && <span className="stage-status-pill">On stage</span>}
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </StageCard>

          <StageCard title="Scene Outliner">
            <div className="stage-outliner">
              <span className="stage-outliner-group">Stage Props</span>
              {([
                ['showStageDeck', 'Stage Deck'],
                ['showTrussRig', 'Overhead Truss'],
                ['showScaleFigure', 'Performer 1.75 m'],
                ['showGrid', 'Floor Grid'],
              ] as const).map(([key, label]) => (
                <button key={key} type="button" className={environment[key] ? 'stage-outliner-toggle is-on' : 'stage-outliner-toggle'} aria-pressed={environment[key]} onClick={() => setEnv(key, !environment[key] as never)}>
                  <span className="stage-prop-dot" aria-hidden="true" />{label}
                </button>
              ))}
              <span className="stage-outliner-group">LED Screens</span>
              {objects.length === 0 && <p className="stage-empty">No screens placed yet.</p>}
              {objects.map((obj) => (
                <div key={obj.id} className={obj.id === selectedId ? 'stage-outliner-row is-selected' : 'stage-outliner-row'}>
                  <button type="button" className="stage-outliner-name" onClick={() => setSelectedId(obj.id)} title={obj.label}>
                    <span>{obj.label}</span>
                    <small>{(obj.widthM * obj.scale[0]).toFixed(1)}×{(obj.heightM * obj.scale[1]).toFixed(1)}</small>
                  </button>
                  <button type="button" aria-label={`Toggle visibility for ${obj.label}`} aria-pressed={obj.visible} className={obj.visible ? 'stage-outliner-icon' : 'stage-outliner-icon is-off'} onClick={() => update(obj.id, { visible: !obj.visible })}>{obj.visible ? '◉' : '○'}</button>
                  <button type="button" aria-label={`Toggle lock for ${obj.label}`} aria-pressed={obj.locked} className={obj.locked ? 'stage-outliner-icon is-locked' : 'stage-outliner-icon'} onClick={() => update(obj.id, { locked: !obj.locked })}>{obj.locked ? '🔒' : '🔓'}</button>
                  <button type="button" aria-label={`Duplicate ${obj.label}`} className="stage-outliner-icon" onClick={() => duplicate(obj.id)}>＋</button>
                  <button type="button" aria-label={`Delete ${obj.label}`} className="stage-outliner-icon" onClick={() => remove(obj.id)}>×</button>
                </div>
              ))}
            </div>
          </StageCard>
        </aside>

        <div className="stage-center">
          <StageViewport3D
            ref={viewportRef}
            objects={objects}
            shadingMode={shading}
            environment={environment}
            selectedId={selectedId}
            transformMode={mode}
            coordinateSpace={space}
            axisLock={axis}
            snapSettings={snapSettings}
            cameraPreset={preset}
            projection={projection}
            viewportLayout={layout}
            onSelect={setSelectedId}
            onTransformPreview={previewTransform}
            onTransformCommit={commitTransform}
          />
          <div className="stage-shortcut-strip" aria-hidden="true">
            <span><kbd>G</kbd><kbd>R</kbd><kbd>S</kbd> tools</span>
            <span><kbd>X</kbd><kbd>Y</kbd><kbd>Z</kbd> axis</span>
            <span><kbd>L</kbd> space</span>
            <span><kbd>M</kbd> magnet</span>
            <span><kbd>5</kbd> ortho</span>
            <span><kbd>F</kbd> frame</span>
            <span><kbd>Home</kbd> all</span>
            <span><kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Q</kbd> quad</span>
            <span><kbd>Shift</kbd>+<kbd>D</kbd> duplicate</span>
            <span><kbd>Ctrl</kbd>+<kbd>Z</kbd> undo</span>
          </div>
          <p className="stage-note">This preview validates proportion and cabinet layout. It is not a structural or rigging approval.</p>
        </div>

        <aside className="stage-dock stage-dock-right stage-inspector" aria-label="Properties inspector">
          <StageCard title="Stage">
            <label className="stage-field"><span>Stage name</span><input className="stage-input" aria-label="Stage name" value={stageName} onChange={(event) => setStageName(event.target.value)} /></label>
            <div className="stage-readout">
              <span><strong>{objects.length}</strong> screens · <strong>{totalWidth.toFixed(2)}</strong> m total width</span>
              <span>Deck {environment.deckWidthM}×{environment.deckDepthM}×{environment.deckHeightM} m</span>
            </div>
          </StageCard>

          {!selected && (
            <StageCard title="Selection">
              <p className="stage-empty">Select a screen in the viewport or outliner to edit its transform.</p>
            </StageCard>
          )}

          {selected && (
            <>
              <StageCard title="Selected Screen" aside={locked ? <span className="stage-lock-badge">LOCKED</span> : undefined}>
                <div className="stage-npanel-title"><h3>{selected.label}</h3><span className="stage-status-pill">{selected.columns}×{selected.rows}</span></div>
                <div className="stage-chip-row">
                  <button type="button" className="stage-chip" onClick={() => viewportRef.current?.frameSelected()}>Focus</button>
                  <button type="button" className="stage-chip" onClick={() => duplicate(selected.id)}>Duplicate</button>
                  <button type="button" className="stage-chip" onClick={() => { const source = sentPixelMaps.find((item) => item.id === selected.sourceId); if (source) update(selected.id, syncStageObjectFromSent(selected, source)) }} disabled={!selected.sourceId}>Sync Texture</button>
                  <button type="button" className="stage-chip" onClick={() => remove(selected.id)} disabled={locked}>Delete</button>
                </div>
              </StageCard>

              <StageCard title="Transform">
                <span className="stage-field"><span>Position (m)</span></span>
                <div className="stage-axis-row">
                  {(['X', 'Y', 'Z'] as const).map((label, index) => (
                    <StageNumberInput key={label} label={label} axis={label.toLowerCase() as 'x' | 'y' | 'z'} ariaLabel={`${label} position`} value={selected.position[index]} step={0.05} disabled={locked}
                      onCommit={(value) => update(selected.id, { position: selected.position.map((current, i) => (i === index ? value : current)) as [number, number, number] })} />
                  ))}
                </div>
                <div className="stage-two-col">
                  <StageNumberInput label="Trim Y (m)" ariaLabel="Trim Y" value={getScreenBottomY(selected)} step={0.05} min={0} disabled={locked}
                    onCommit={(value) => update(selected.id, setScreenBottomTrim(selected, value))} />
                  <label className="stage-field"><span>Y quick</span>
                    <div className="stage-chip-row">
                      <button type="button" className="stage-chip" disabled={locked} onClick={() => update(selected.id, { position: groundStageObjectToFloor(selected).position })}>Floor Y=0</button>
                      <button type="button" className="stage-chip" disabled={locked} onClick={() => update(selected.id, { position: [0, selected.position[1], selected.position[2]] })}>Center X</button>
                    </div>
                  </label>
                </div>

                <span className="stage-field"><span>Rotation (deg)</span></span>
                <div className="stage-axis-row">
                  {(['Rx', 'Ry', 'Rz'] as const).map((label, index) => (
                    <StageNumberInput key={label} label={label} ariaLabel={`${label} rotation`} value={selected.rotationDeg[index]} step={5} disabled={locked}
                      onCommit={(value) => update(selected.id, { rotationDeg: selected.rotationDeg.map((current, i) => (i === index ? value : current)) as [number, number, number] })} />
                  ))}
                </div>
                <div className="stage-chip-row">
                  {[-30, -15, 0, 15, 30, 90].map((deg) => (
                    <button key={deg} type="button" className="stage-chip" disabled={locked} onClick={() => update(selected.id, { rotationDeg: [selected.rotationDeg[0], deg, selected.rotationDeg[2]] })}>{deg > 0 ? `+${deg}°` : `${deg}°`}</button>
                  ))}
                </div>

                <span className="stage-field"><span>Scale</span></span>
                <div className="stage-axis-row">
                  {(['Sx', 'Sy', 'Sz'] as const).map((label, index) => (
                    <StageNumberInput key={label} label={label} ariaLabel={`${label} scale`} value={selected.scale[index]} step={0.05} min={0.05} disabled={locked}
                      onCommit={(value) => update(selected.id, { scale: applyUniformScaleChange(selected.scale, index as 0 | 1 | 2, value, selected.uniformScale) })} />
                  ))}
                </div>
                <label className="stage-check">
                  <input type="checkbox" checked={selected.uniformScale} disabled={locked} onChange={(event) => update(selected.id, { uniformScale: event.target.checked })} /> Uniform Scale
                </label>
                <button type="button" className="stage-mini-btn" disabled={locked} onClick={() => update(selected.id, { scale: [1, 1, 1], rotationDeg: [0, 0, 0] })}>Reset Transform</button>
              </StageCard>

              <StageCard title="LED Wall & Curve">
                <label className="stage-field"><span>Curve° ({selected.curveDeg > 0 ? 'convex' : selected.curveDeg < 0 ? 'concave' : 'flat'})</span>
                  <input className="stage-input" type="range" aria-label="Curve degrees" min={-90} max={90} step={1} value={selected.curveDeg} disabled={locked}
                    onChange={(event) => update(selected.id, { curveDeg: Math.max(-90, Math.min(90, Number(event.target.value))) })} />
                </label>
                <div className="stage-two-col">
                  <StageNumberInput label="Curve°" ariaLabel="Curve value" value={selected.curveDeg} step={1} min={-90} max={90} disabled={locked} onCommit={(value) => update(selected.id, { curveDeg: value })} />
                  <StageNumberInput label="Depth (m)" ariaLabel="Depth" value={selected.depthM} step={0.01} min={0.02} disabled={locked} onCommit={(value) => update(selected.id, { depthM: value })} />
                </div>
                <div className="stage-readout">
                  <span>Size <strong>{selectedDims!.widthM.toFixed(2)} × {selectedDims!.heightM.toFixed(2)} × {selectedDims!.depthM.toFixed(2)} m</strong></span>
                  <span>Pixels <strong>{(selected.columns * selected.rows).toLocaleString()}</strong> · Cabinets <strong>{selected.columns}×{selected.rows}</strong></span>
                  <span>Curve radius <strong>{curveRadius === null ? 'flat' : Math.abs(curveRadius).toFixed(2) + ' m'}</strong>{curveRadius === null ? '' : curveRadius > 0 ? ' convex' : ' concave'}</span>
                </div>
                <div className="stage-chip-row">
                  <button type="button" className="stage-chip" disabled={locked} onClick={() => update(selected.id, mirrorStageScreenX(selected))}>Mirror Across X=0</button>
                  <button type="button" className="stage-chip" disabled={locked} onClick={() => applyAdjacent(selected, 'left')}>Place Left of</button>
                  <button type="button" className="stage-chip" disabled={locked} onClick={() => applyAdjacent(selected, 'right')}>Place Right of</button>
                  <button type="button" className="stage-chip" disabled={locked} onClick={() => applyAdjacent(selected, 'top')}>Stack Above</button>
                </div>
              </StageCard>
            </>
          )}

          <StageCard title="Environment & Lighting">
            <div className="stage-two-col">
              <StageNumberInput label="Deck Width (m)" ariaLabel="Deck Width" value={environment.deckWidthM} step={0.1} min={2} onCommit={(value) => setEnv('deckWidthM', value)} />
              <StageNumberInput label="Deck Depth (m)" ariaLabel="Deck Depth" value={environment.deckDepthM} step={0.1} min={2} onCommit={(value) => setEnv('deckDepthM', value)} />
              <StageNumberInput label="Deck Height (m)" ariaLabel="Deck Height" value={environment.deckHeightM} step={0.05} min={0} onCommit={(value) => setEnv('deckHeightM', value)} />
              <StageNumberInput label="Grid Size (m)" ariaLabel="Grid Size" value={environment.gridSizeM} step={0.5} min={0.25} onCommit={(value) => setEnv('gridSizeM', value)} />
            </div>
            <StageNumberInput label="Truss Height (m)" ariaLabel="Truss Height" value={environment.trussHeightM} step={0.25} min={3} onCommit={(value) => setEnv('trussHeightM', value)} />
            <StageNumberInput label="Ambient Light" ariaLabel="Ambient Light" value={environment.ambientIntensity} step={0.1} min={0} max={3} onCommit={(value) => setEnv('ambientIntensity', value)} />
            <label className="stage-field"><span>LED Glow Brightness</span>
              <input className="stage-input" aria-label="LED Glow Brightness" type="range" min={0} max={3} step={0.05} value={environment.screenEmissive} onChange={(event) => setEnv('screenEmissive', Number(event.target.value))} />
            </label>
            <label className="stage-field"><span>Viewport Background</span>
              <input className="stage-input" aria-label="Viewport Background" type="color" value={environment.bgColor} onChange={(event) => setEnv('bgColor', event.target.value)} />
            </label>
            <div className="stage-chip-row">
              <button type="button" className="stage-chip" aria-pressed={environment.showTrussRig} onClick={() => setEnv('showTrussRig', !environment.showTrussRig)}>{environment.showTrussRig ? 'Truss On' : 'Truss Off'}</button>
              <button type="button" className="stage-chip" aria-pressed={environment.showScaleFigure} onClick={() => setEnv('showScaleFigure', !environment.showScaleFigure)}>{environment.showScaleFigure ? 'Performer On' : 'Performer Off'}</button>
            </div>
          </StageCard>
        </aside>
      </div>

      <SavedStagesGallery
        items={savedStages}
        activeId={activeSavedId}
        statusMessage={statusMessage}
        onSaveCurrent={saveCurrent}
        onLoad={loadSaved}
        onSaveToItem={saveToItem}
        onRenameItem={renameSaved}
        onDeleteItem={(id) => persistSaved(savedStages.filter((entry) => entry.id !== id))}
        onClearAll={() => { persistSaved([]); setActiveSavedId(null); setStatusMessage(undefined) }}
        onImportList={importSaved}
      />
    </section>
  )

  function applyAdjacent(target: StageScreenObject, side: StageAdjacentSide) {
    const reference = objectsRef.current.find((obj) => obj.id !== target.id)
    if (!reference) return
    update(target.id, snapStageObjectAdjacent(target, reference, side, 0.1))
  }
}
