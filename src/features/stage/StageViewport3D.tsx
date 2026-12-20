import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js'
import type { StageAxisLock, StageCameraPreset, StageCoordinateSpace, StageEnvironmentSettings, StageProjectionMode, StageScreenObject, StageShadingMode, StageSnapSettings, StageTransformMode, StageViewportLayout } from '../../domain/stage/stage-3d-model'
import { buildStageEnvironment, disposeEnvironment } from './stage-environment'
import { buildStageScreen, disposeObject3D } from './stage-mesh-builder'

export type StageViewportHandle = {
  frameSelected: () => void
  frameAll: () => void
  applyPreset: (preset: StageCameraPreset) => void
  capturePngDataUrl: () => string | undefined
  captureThumbnailDataUrl: (maxWidth?: number) => string | undefined
}

type Props = {
  objects: StageScreenObject[]
  shadingMode: StageShadingMode
  environment: StageEnvironmentSettings
  selectedId: string | null
  transformMode?: StageTransformMode
  coordinateSpace?: StageCoordinateSpace
  axisLock?: StageAxisLock
  snapSettings?: StageSnapSettings
  cameraPreset?: StageCameraPreset
  projection?: StageProjectionMode
  viewportLayout?: StageViewportLayout
  onSelect: (id: string | null) => void
  onTransformPreview?: (id: string, transform: Pick<StageScreenObject, 'position' | 'rotationDeg' | 'scale'>) => void
  onTransformCommit?: (id: string, transform: Pick<StageScreenObject, 'position' | 'rotationDeg' | 'scale'>) => void
  onViewChange?: (view: { label: string; preset: StageCameraPreset; projection: StageProjectionMode }) => void
}

const AXIS_HEX = { x: '#ff3352', y: '#8bdc00', z: '#2890ff' } as const
const ORANGE = '#ff9f2c'
const BASE_DISTANCE = 16

// Detect on a throwaway canvas: creating a context on the real one first would lock in
// the default preserveDrawingBuffer:false and make PNG/thumbnail capture come back black.
export function isWebGLAvailable(): boolean {
  if (typeof document === 'undefined') return false
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return false
  try {
    const probe = document.createElement('canvas')
    return Boolean(probe.getContext('webgl2') ?? probe.getContext('webgl'))
  } catch {
    return false
  }
}

function fitOrtho(camera: THREE.OrthographicCamera, halfWidth: number, halfHeight: number) {
  camera.left = -halfWidth
  camera.right = halfWidth
  camera.top = halfHeight
  camera.bottom = -halfHeight
  camera.updateProjectionMatrix()
}

function presetDirection(preset: StageCameraPreset): THREE.Vector3 {
  switch (preset) {
    case 'front': return new THREE.Vector3(0, 0, 1)
    case 'back': return new THREE.Vector3(0, 0, -1)
    case 'right': return new THREE.Vector3(1, 0, 0)
    case 'left': return new THREE.Vector3(-1, 0, 0)
    case 'top': return new THREE.Vector3(0, 1, 0.0001)
    case 'audience': return new THREE.Vector3(0, 0.12, 1)
    default: return new THREE.Vector3(1, 0.62, 1.35)
  }
}

const PRESET_LABELS: Record<StageCameraPreset, string> = {
  perspective: 'User', front: 'Front', back: 'Back', right: 'Right', left: 'Left', top: 'Top', audience: 'FOH',
}

export const StageViewport3D = forwardRef<StageViewportHandle, Props>(function StageViewport3D({
  objects, shadingMode, environment, selectedId,
  transformMode = 'select', coordinateSpace = 'world', axisLock = 'free',
  snapSettings, cameraPreset = 'perspective', projection = 'perspective', viewportLayout = 'single',
  onSelect, onTransformPreview, onTransformCommit, onViewChange,
}, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [available, setAvailable] = useState(true)
  const [hud, setHud] = useState<{ label: string; projection: StageProjectionMode; delta?: string }>({ label: 'User', projection })

  const rendererRef = useRef<THREE.WebGLRenderer | undefined>(undefined)
  const sceneRef = useRef<THREE.Scene | undefined>(undefined)
  const perspectiveRef = useRef<THREE.PerspectiveCamera | undefined>(undefined)
  const orthoRef = useRef<THREE.OrthographicCamera | undefined>(undefined)
  const quadCamsRef = useRef<{ top: THREE.OrthographicCamera; front: THREE.OrthographicCamera; right: THREE.OrthographicCamera } | undefined>(undefined)
  const orbitRef = useRef<OrbitControls | undefined>(undefined)
  const transformRef = useRef<TransformControls | undefined>(undefined)
  const orbitTargetRef = useRef(new THREE.Vector3(0, 1.5, 0))
  const groupsRef = useRef(new Map<string, THREE.Group>())
  const envGroupRef = useRef<THREE.Group | undefined>(undefined)
  const selectionBoxRef = useRef<THREE.LineSegments | undefined>(undefined)
  const axisGuideRef = useRef<THREE.Line | undefined>(undefined)
  const activeCameraRef = useRef<THREE.PerspectiveCamera | THREE.OrthographicCamera | undefined>(undefined)
  const captureFrameRef = useRef<(() => HTMLCanvasElement | undefined)>(() => undefined)
  const quadIndexRef = useRef(0)
  const draggingRef = useRef(false)
  const downPointRef = useRef<{ x: number; y: number } | null>(null)
  const lastLiveRef = useRef<{ id: string; transform: Pick<StageScreenObject, 'position' | 'rotationDeg' | 'scale'> } | null>(null)
  const objectsRef = useRef(objects)
  const callbacksRef = useRef({ onSelect, onTransformPreview, onTransformCommit, onViewChange })
  const layoutRef = useRef(viewportLayout)
  const projectionRef = useRef(projection)
  const selectedRef = useRef(selectedId)
  const lastPresetRef = useRef<StageCameraPreset | null>(null)
  const lastProjectionRef = useRef<StageProjectionMode | null>(null)

  objectsRef.current = objects
  callbacksRef.current = { onSelect, onTransformPreview, onTransformCommit, onViewChange }
  layoutRef.current = viewportLayout
  projectionRef.current = projection
  selectedRef.current = selectedId

  // ---- mount-only engine -------------------------------------------------
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !isWebGLAvailable()) { setAvailable(false); return }

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, alpha: false })
    } catch { setAvailable(false); return }
    renderer.setPixelRatio(Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2))

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(environment.bgColor)
    const perspective = new THREE.PerspectiveCamera(45, 1, 0.05, 2000)
    const ortho = new THREE.OrthographicCamera(-12, 12, 8, -8, 0.05, 2000)
    const top = new THREE.OrthographicCamera(-12, 12, 8, -8, 0.05, 2000)
    const front = new THREE.OrthographicCamera(-12, 12, 8, -8, 0.05, 2000)
    const right = new THREE.OrthographicCamera(-12, 12, 8, -8, 0.05, 2000)

    const target = new THREE.Vector3(0, 1.5, 0)
    const distance = BASE_DISTANCE
    perspective.position.copy(target).addScaledVector(presetDirection('perspective'), distance)
    ortho.position.copy(target).addScaledVector(presetDirection('perspective'), distance)
    top.position.copy(target).addScaledVector(presetDirection('top'), distance)
    front.position.copy(target).addScaledVector(presetDirection('front'), distance)
    right.position.copy(target).addScaledVector(presetDirection('right'), distance)
    for (const camera of [perspective, ortho, top, front, right]) { camera.lookAt(target); camera.updateProjectionMatrix() }

    rendererRef.current = renderer
    sceneRef.current = scene
    perspectiveRef.current = perspective
    orthoRef.current = ortho
    quadCamsRef.current = { top, front, right }
    orbitTargetRef.current = target.clone()

    const orbit = new OrbitControls(projection === 'orthographic' ? ortho : perspective, canvas)
    orbit.enableDamping = true
    orbit.dampingFactor = 0.12
    orbit.screenSpacePanning = true
    orbit.target.copy(target)
    orbit.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    }
    orbit.listenToKeyEvents(window)
    orbit.update()
    orbitRef.current = orbit

    const transform = new TransformControls(projection === 'orthographic' ? ortho : perspective, canvas)
    transform.setTranslationSnap(null)
    transform.setRotationSnap(null)
    transform.setScaleSnap(null)
    scene.add(transform.getHelper())
    transformRef.current = transform

    const raycaster = new THREE.Raycaster()

    const getActiveCamera = () => (projectionRef.current === 'orthographic' ? ortho : perspective)
    activeCameraRef.current = getActiveCamera()

    const quadCameraAt = (x: number, y: number, width: number, height: number) => {
      const left = x < width / 2
      const upper = y < height / 2
      if (left && upper) return top
      if (left && !upper) return front
      if (!left && upper) return right
      return getActiveCamera()
    }

    const ndcFor = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      const w = rect.width || 1
      const h = rect.height || 1
      const x = event.clientX - rect.left
      const y = event.clientY - rect.top
      if (layoutRef.current === 'quad') {
        const halfW = w / 2
        const halfH = h / 2
        const localX = x < halfW ? x : x - halfW
        const localY = y < halfH ? y : y - halfH
        return { camera: quadCameraAt(x, y, w, h), ndc: new THREE.Vector2((localX / halfW) * 2 - 1, -(localY / halfH) * 2 + 1) }
      }
      return { camera: getActiveCamera(), ndc: new THREE.Vector2((x / w) * 2 - 1, -(y / h) * 2 + 1) }
    }

    const onPointerDown = (event: PointerEvent) => {
      downPointRef.current = { x: event.clientX, y: event.clientY }
      if (layoutRef.current === 'quad') {
        const rect = canvas.getBoundingClientRect()
        const x = event.clientX - rect.left
        const y = event.clientY - rect.top
        const camera = quadCameraAt(x, y, rect.width, rect.height)
        quadIndexRef.current = camera === top ? 0 : camera === front ? 1 : camera === right ? 2 : 3
        orbit.object = camera
        transform.camera = camera
      }
    }

    const onPointerUp = (event: PointerEvent) => {
      const down = downPointRef.current
      downPointRef.current = null
      if (!down || draggingRef.current) return
      const travel = Math.hypot(event.clientX - down.x, event.clientY - down.y)
      if (travel >= 4) return
      const { camera, ndc } = ndcFor(event)
      raycaster.setFromCamera(ndc, camera)
      const meshes = [...groupsRef.current.values()]
      const hit = raycaster.intersectObjects(meshes, true).find((item) => item.object.visible)
      let foundId: string | null = null
      let node: THREE.Object3D | null = hit?.object ?? null
      while (node && !foundId) {
        const id = node.userData?.stageObjectId as string | undefined
        if (id) foundId = id
        node = node.parent
      }
      callbacksRef.current.onSelect(foundId)
    }

    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointerup', onPointerUp)

    const toTransform = (group: THREE.Group): Pick<StageScreenObject, 'position' | 'rotationDeg' | 'scale'> => ({
      position: [group.position.x, group.position.y, group.position.z],
      rotationDeg: [THREE.MathUtils.radToDeg(group.rotation.x), THREE.MathUtils.radToDeg(group.rotation.y), THREE.MathUtils.radToDeg(group.rotation.z)],
      scale: [group.scale.x, group.scale.y, group.scale.z],
    })

    const onDraggingChanged = (event: { value: unknown }) => {
      const dragging = event.value === true
      draggingRef.current = dragging
      orbit.enabled = !dragging
      const attached = transform.object as THREE.Group | undefined
      const id = attached?.userData?.stageObjectId as string | undefined
      if (!dragging && id) {
        const live = lastLiveRef.current
        lastLiveRef.current = null
        if (live) callbacksRef.current.onTransformCommit?.(live.id, live.transform)
        else callbacksRef.current.onTransformCommit?.(id, toTransform(attached as THREE.Group))
      }
    }

    const onObjectChange = () => {
      const attached = transform.object as THREE.Group | undefined
      if (!attached) return
      const id = attached.userData?.stageObjectId as string | undefined
      if (!id) return
      const next = toTransform(attached)
      lastLiveRef.current = { id, transform: next }
      callbacksRef.current.onTransformPreview?.(id, next)
      const mode = transform.getMode()
      const target: StageScreenObject | undefined = objectsRef.current.find((obj) => obj.id === id)
      setHud((current) => ({ ...current, delta: describeDelta(mode, next, target) }))
    }

    transform.addEventListener('dragging-changed', onDraggingChanged)
    transform.addEventListener('objectChange', onObjectChange)

    const sizeRef = { width: 1, height: 1 }
    const applyCameras = () => {
      const aspect = sizeRef.width / Math.max(1, sizeRef.height)
      perspective.aspect = aspect
      perspective.updateProjectionMatrix()
      const halfHeight = Math.max(4, 5 / Math.min(1, aspect))
      const halfWidth = halfHeight * aspect
      fitOrtho(ortho, halfWidth, halfHeight)
      fitOrtho(top, halfWidth, halfHeight)
      fitOrtho(front, halfWidth, halfHeight)
      fitOrtho(right, halfWidth, halfHeight)
    }

    const resize = () => {
      const width = canvas.clientWidth || 800
      const height = canvas.clientHeight || 520
      sizeRef.width = width
      sizeRef.height = height
      renderer.setSize(width, height, false)
      applyCameras()
    }

    const renderQuad = (camera: THREE.Camera, x: number, y: number, w: number, h: number) => {
      renderer.setViewport(x, y, w, h)
      renderer.setScissor(x, y, w, h)
      renderer.render(scene, camera)
    }

    let frame = 0
    const animate = () => {
      orbit.update()
      const width = canvas.clientWidth || 800
      const height = canvas.clientHeight || 520
      if (layoutRef.current === 'quad') {
        renderer.setScissorTest(true)
        const halfW = Math.floor(width / 2)
        const halfH = Math.floor(height / 2)
        renderQuad(top, 0, halfH, halfW, halfH)
        renderQuad(front, 0, 0, halfW, halfH)
        renderQuad(right, halfW, halfH, halfW, halfH)
        renderQuad(getActiveCamera(), halfW, 0, halfW, halfH)
        renderer.setScissorTest(false)
      } else {
        renderer.setScissorTest(false)
        renderer.setViewport(0, 0, width, height)
        renderer.render(scene, getActiveCamera())
      }
      frame = requestAnimationFrame(animate)
    }

    // Capture by reading the framebuffer directly. In this environment toDataURL/drawImage
    // return an empty (transparent) image even with preserveDrawingBuffer, while readPixels
    // returns the real frame — so render synchronously, then transfer the pixels.
    captureFrameRef.current = () => {
      const width = Math.max(1, canvas.clientWidth || 800)
      const height = Math.max(1, canvas.clientHeight || 520)
      try {
        renderer.setRenderTarget(null)
        renderer.setScissorTest(false)
        renderer.setViewport(0, 0, width, height)
        renderer.render(scene, getActiveCamera())
      } catch {
        return undefined
      }
      const gl = renderer.getContext()
      const pixels = new Uint8Array(width * height * 4)
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      const out = document.createElement('canvas')
      out.width = width
      out.height = height
      const ctx = out.getContext('2d')
      if (!ctx) return undefined
      const image = ctx.createImageData(width, height)
      const rowBytes = width * 4
      for (let y = 0; y < height; y += 1) {
        const sourceStart = (height - 1 - y) * rowBytes
        const targetStart = y * rowBytes
        image.data.set(pixels.subarray(sourceStart, sourceStart + rowBytes), targetStart)
        for (let x = 0; x < width; x += 1) image.data[targetStart + x * 4 + 3] = 255
      }
      ctx.putImageData(image, 0, 0)
      return out
    }

    resize()
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(resize)
    observer?.observe(canvas)
    frame = requestAnimationFrame(animate)

    return () => {
      cancelAnimationFrame(frame)
      observer?.disconnect()
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointerup', onPointerUp)
      transform.removeEventListener('dragging-changed', onDraggingChanged)
      transform.removeEventListener('objectChange', onObjectChange)
      transform.detach()
      transform.dispose()
      orbit.dispose()
      groupsRef.current.forEach((group) => { scene.remove(group); disposeObject3D(group) })
      groupsRef.current.clear()
      if (envGroupRef.current) { scene.remove(envGroupRef.current); disposeEnvironment(envGroupRef.current) }
      if (selectionBoxRef.current) { scene.remove(selectionBoxRef.current); disposeObject3D(selectionBoxRef.current) }
      if (axisGuideRef.current) { scene.remove(axisGuideRef.current); disposeObject3D(axisGuideRef.current) }
      renderer.dispose()
      rendererRef.current = undefined
      sceneRef.current = undefined
    }
  }, [])

  // ---- incremental object reconciliation ---------------------------------
  useEffect(() => {
    const scene = sceneRef.current
    const transform = transformRef.current
    if (!scene) return
    const groups = groupsRef.current
    const wanted = new Map(objects.map((obj) => [obj.id, obj]))

    for (const [id, group] of groups) {
      const obj = wanted.get(id)
      if (!obj) {
        transform?.detach()
        scene.remove(group)
        disposeObject3D(group)
        groups.delete(id)
      }
    }

    const needsRebuild = (group: THREE.Group, obj: StageScreenObject) => {
      const meta = group.userData as Record<string, unknown>
      return meta.shading !== shadingMode
        || meta.seams !== environment.showCabinetSeams
        || meta.emissive !== environment.screenEmissive
        || meta.selected !== (obj.id === selectedId)
        || meta.locked !== obj.locked
        || meta.columns !== obj.columns
        || meta.rows !== obj.rows
    }

    for (const obj of objects) {
      const existing = groups.get(obj.id)
      if (!existing) {
        const group = buildStageScreen(obj, {
          shading: shadingMode, showSeams: environment.showCabinetSeams,
          selected: obj.id === selectedId, emissive: environment.screenEmissive,
        })
        group.userData = { ...group.userData, shading: shadingMode, seams: environment.showCabinetSeams, emissive: environment.screenEmissive, selected: obj.id === selectedId, locked: obj.locked, columns: obj.columns, rows: obj.rows }
        groups.set(obj.id, group)
        scene.add(group)
        continue
      }
      if (draggingRef.current) {
        existing.visible = obj.visible
        continue
      }
      if (needsRebuild(existing, obj)) {
        const wasAttached = transform?.object === existing
        scene.remove(existing)
        disposeObject3D(existing)
        const group = buildStageScreen(obj, {
          shading: shadingMode, showSeams: environment.showCabinetSeams,
          selected: obj.id === selectedId, emissive: environment.screenEmissive,
        })
        group.userData = { ...group.userData, shading: shadingMode, seams: environment.showCabinetSeams, emissive: environment.screenEmissive, selected: obj.id === selectedId, locked: obj.locked, columns: obj.columns, rows: obj.rows }
        groups.set(obj.id, group)
        scene.add(group)
        if (wasAttached) transform?.attach(group)
      } else {
        const group = existing
        group.position.set(...obj.position)
        group.rotation.set(...obj.rotationDeg.map(THREE.MathUtils.degToRad) as [number, number, number])
        group.scale.set(...obj.scale)
        group.visible = obj.visible
      }
    }
  }, [objects, shadingMode, environment.showCabinetSeams, environment.screenEmissive, selectedId])

  // ---- incremental environment -------------------------------------------
  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return
    if (envGroupRef.current) { scene.remove(envGroupRef.current); disposeEnvironment(envGroupRef.current) }
    const group = buildStageEnvironment({ settings: environment, screens: objectsRef.current })
    envGroupRef.current = group
    scene.add(group)
    scene.background = new THREE.Color(environment.bgColor)
  }, [environment])

  // ---- gizmo mode / space / axis / snap ----------------------------------
  useEffect(() => {
    const transform = transformRef.current
    if (!transform) return
    const selected = objects.find((obj) => obj.id === selectedId)
    const group = selected ? groupsRef.current.get(selected.id) : undefined
    if (!group || !selected || selected.locked || !selected.visible || transformMode === 'select') {
      transform.detach()
    } else {
      if (transform.object !== group) transform.attach(group)
      transform.setMode(transformMode === 'rotate' ? 'rotate' : transformMode === 'scale' ? 'scale' : 'translate')
      transform.setSpace(coordinateSpace === 'local' ? 'local' : 'world')
      transform.showX = axisLock === 'free' || axisLock === 'x'
      transform.showY = axisLock === 'free' || axisLock === 'y'
      transform.showZ = axisLock === 'free' || axisLock === 'z'
    }
    if (snapSettings?.enabled) {
      transform.setTranslationSnap(snapSettings.moveStepM)
      transform.setRotationSnap(THREE.MathUtils.degToRad(snapSettings.rotateStepDeg))
      transform.setScaleSnap(snapSettings.scaleStep)
    } else {
      transform.setTranslationSnap(null)
      transform.setRotationSnap(null)
      transform.setScaleSnap(null)
    }
  }, [objects, selectedId, transformMode, coordinateSpace, axisLock, snapSettings])

  // ---- projection swap & camera preset -----------------------------------
  useEffect(() => {
    const orbit = orbitRef.current
    const transform = transformRef.current
    if (!orbit || !transform) return
    const camera = projection === 'orthographic' ? orthoRef.current : perspectiveRef.current
    if (!camera) return
    orbit.object = camera
    transform.camera = camera
    activeCameraRef.current = camera
    if (lastProjectionRef.current !== projection || lastPresetRef.current !== cameraPreset) {
      const distance = Math.max(8, camera.position.distanceTo(orbit.target))
      camera.position.copy(orbit.target).addScaledVector(presetDirection(cameraPreset), distance)
      lastProjectionRef.current = projection
      lastPresetRef.current = cameraPreset
    }
    orbit.update()
  }, [projection, cameraPreset])

  // ---- selection outline & axis guide ------------------------------------
  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return
    if (selectionBoxRef.current) { scene.remove(selectionBoxRef.current); disposeObject3D(selectionBoxRef.current); selectionBoxRef.current = undefined }
    if (axisGuideRef.current) { scene.remove(axisGuideRef.current); disposeObject3D(axisGuideRef.current); axisGuideRef.current = undefined }

    const selected = objects.find((obj) => obj.id === selectedId)
    if (!selected) return

    const group = groupsRef.current.get(selected.id)
    if (group) {
      const box = new THREE.BoxHelper(group, selected.locked ? '#f59e0b' : ORANGE)
      const material = box.material as THREE.LineBasicMaterial
      material.depthTest = false
      material.transparent = true
      ;(box as THREE.BoxHelper).update?.()
      selectionBoxRef.current = box
      scene.add(box)
    }

    if (axisLock !== 'free') {
      const length = Math.max(8, selected.widthM * selected.scale[0] * 3)
      const origin = new THREE.Vector3(...selected.position)
      const endpoints: Record<'x' | 'y' | 'z', [THREE.Vector3, THREE.Vector3]> = {
        x: [origin.clone().add(new THREE.Vector3(-length, 0, 0)), origin.clone().add(new THREE.Vector3(length, 0, 0))],
        y: [origin.clone().add(new THREE.Vector3(0, -length, 0)), origin.clone().add(new THREE.Vector3(0, length, 0))],
        z: [origin.clone().add(new THREE.Vector3(0, 0, -length)), origin.clone().add(new THREE.Vector3(0, 0, length))],
      }
      const [start, end] = endpoints[axisLock]
      const geometry = new THREE.BufferGeometry().setFromPoints([start, end])
      const material = new THREE.LineBasicMaterial({ color: AXIS_HEX[axisLock], depthTest: false, transparent: true, opacity: 0.9 })
      const line = new THREE.Line(geometry, material)
      axisGuideRef.current = line
      scene.add(line)
    }
  }, [objects, selectedId, axisLock])

  // ---- HUD label ---------------------------------------------------------
  useEffect(() => {
    const selected = objects.find((obj) => obj.id === selectedId)
    const label = selected ? `${PRESET_LABELS[cameraPreset]} · ${selected.label} · ${(selected.widthM * selected.scale[0]).toFixed(2)} × ${(selected.heightM * selected.scale[1]).toFixed(2)} m` : `${PRESET_LABELS[cameraPreset]} View`
    setHud((current) => ({ ...current, label, projection }))
    callbacksRef.current.onViewChange?.({ label, preset: cameraPreset, projection })
  }, [objects, selectedId, cameraPreset, projection])

  // ---- imperative handle -------------------------------------------------
  useImperativeHandle(ref, () => ({
    frameSelected: () => frameObjects(objects.filter((obj) => obj.id === selectedId)),
    frameAll: () => frameObjects(objects),
    applyPreset: () => undefined,
    capturePngDataUrl: () => { const canvas = captureFrameRef.current(); return canvas ? canvas.toDataURL('image/png') : undefined },
    captureThumbnailDataUrl: (maxWidth = 320) => captureThumbnail(maxWidth),
  }), [objects, selectedId])

  function frameObjects(list: StageScreenObject[]) {
    const orbit = orbitRef.current
    const camera = activeCameraRef.current
    if (!orbit || !camera) return
    if (list.length === 0) {
      orbit.target.set(0, 1.5, 0)
      const distance = 24
      camera.position.copy(orbit.target).addScaledVector(presetDirection('perspective'), distance)
      orbit.update()
      return
    }
    const box = new THREE.Box3()
    for (const obj of list) {
      const half = new THREE.Vector3(obj.widthM * obj.scale[0] / 2, obj.heightM * obj.scale[1] / 2, Math.max(0.1, obj.depthM) / 2)
      const center = new THREE.Vector3(...obj.position)
      box.expandByPoint(center.clone().sub(half))
      box.expandByPoint(center.clone().add(half))
    }
    const center = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3())
    const radius = Math.max(1, size.length() / 2)
    const direction = camera.position.clone().sub(orbit.target).normalize()
    orbit.target.copy(center)
    camera.position.copy(center).addScaledVector(direction, radius * 1.8)
    if (camera instanceof THREE.PerspectiveCamera) camera.updateProjectionMatrix()
    orbit.update()
  }

  function captureThumbnail(maxWidth: number): string | undefined {
    const source = captureFrameRef.current()
    if (!source || !source.width || !source.height) return undefined
    const scale = Math.min(1, maxWidth / Math.max(1, source.width))
    const out = document.createElement('canvas')
    out.width = Math.max(1, Math.round(source.width * scale))
    out.height = Math.max(1, Math.round(source.height * scale))
    const ctx = out.getContext('2d')
    if (!ctx) return undefined
    try { ctx.drawImage(source, 0, 0, out.width, out.height); return out.toDataURL('image/png') } catch { return undefined }
  }

  function queryOrientation(axis: 'x' | 'y' | 'z', direction: 1 | -1) {
    const orbit = orbitRef.current
    const camera = activeCameraRef.current
    if (!orbit || !camera) return
    const preset: StageCameraPreset = axis === 'y' ? 'top' : axis === 'z' ? (direction > 0 ? 'front' : 'back') : direction > 0 ? 'right' : 'left'
    const distance = Math.max(8, camera.position.distanceTo(orbit.target))
    const dir = presetDirection(preset)
    camera.position.copy(orbit.target).addScaledVector(dir, distance)
    orbit.update()
    callbacksRef.current.onViewChange?.({ label: PRESET_LABELS[preset], preset, projection: projectionRef.current })
  }

  const layoutLabel = viewportLayout === 'quad' ? 'Quad View · [Top · Front · Right · 3D]' : `${hud.label}`
  return (
    <div className={`stage-viewport-3d${viewportLayout === 'quad' ? ' is-quad' : ''}`}>
      <canvas ref={canvasRef} aria-label="3D stage viewport" data-testid="stage-canvas" />
      {viewportLayout === 'quad' && (
        <div className="stage-quad-labels" aria-hidden="true">
          <span className="stage-quad-badge is-top">Top Orthographic</span>
          <span className="stage-quad-badge is-front">Front Orthographic</span>
          <span className="stage-quad-badge is-right">Right Orthographic</span>
          <span className="stage-quad-badge is-persp">3D Perspective</span>
          <span className="stage-quad-divider is-v" /><span className="stage-quad-divider is-h" />
        </div>
      )}
      <div className="stage-hud stage-hud-stats" aria-live="polite">
        <span className="stage-hud-title">{layoutLabel}</span>
        <span>{hud.projection === 'orthographic' ? 'Orthographic' : 'Perspective'} · {transformMode === 'select' ? 'Select' : transformMode === 'move' ? 'Move' : transformMode === 'rotate' ? 'Rotate' : 'Scale'} · {coordinateSpace === 'local' ? 'Local' : 'Global'}</span>
        {hud.delta && <span className="stage-hud-delta">{hud.delta}</span>}
      </div>
      <div className="stage-axis-gizmo" role="group" aria-label="View orientation">
        {(['x', 'y', 'z'] as const).map((axis) => (
          <span key={axis} className={`stage-axis-pair stage-axis-${axis}`}>
            <button type="button" aria-label={`Look along +${axis.toUpperCase()}`} onClick={() => queryOrientation(axis, 1)}>+{axis.toUpperCase()}</button>
            <button type="button" aria-label={`Look along -${axis.toUpperCase()}`} onClick={() => queryOrientation(axis, -1)}>−{axis.toUpperCase()}</button>
          </span>
        ))}
      </div>
      {!available && <div className="stage-webgl-fallback" role="status">3D preview unavailable in this environment. Use the outliner and inspector to edit the stage composition.</div>}
    </div>
  )
})

function describeDelta(mode: string, next: Pick<StageScreenObject, 'position' | 'rotationDeg' | 'scale'>, previous?: StageScreenObject): string {
  if (!previous) return ''
  if (mode === 'rotate') {
    const delta = next.rotationDeg.map((value, index) => value - previous.rotationDeg[index])
    return `ΔRot ${delta.map((value, index) => `${'XYZ'[index]}: ${value >= 0 ? '+' : ''}${value.toFixed(1)}°`).join('  ')}`
  }
  if (mode === 'scale') {
    const delta = next.scale.map((value, index) => value - previous.scale[index])
    return `ΔScale ${delta.map((value, index) => `${'XYZ'[index]}: ${value >= 0 ? '+' : ''}${value.toFixed(2)}`).join('  ')}`
  }
  const delta = next.position.map((value, index) => value - previous.position[index])
  return `Δ ${delta.map((value, index) => `${'XYZ'[index]}: ${value >= 0 ? '+' : ''}${value.toFixed(2)} m`).join('  ')}`
}
