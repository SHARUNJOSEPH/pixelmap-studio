import * as THREE from 'three'
import type { StageScreenObject, StageShadingMode } from '../../domain/stage/stage-3d-model'

export type MeshBuildOptions = {
  shading: StageShadingMode
  showSeams: boolean
  selected: boolean
  emissive: number
  onTextureReady?: () => void
}

const TEXTURE_CACHE = new Map<string, THREE.Texture>()
const IMAGE_CACHE = new Map<string, HTMLImageElement>()
const PENDING = new Set<string>()

const SELECTION_COLOR = '#ff9f2c'
const LOCKED_COLOR = '#f59e0b'
const SEAM_COLOR = '#3d5a63'

function textureKey(obj: StageScreenObject) {
  return [obj.imageDataUrl ? obj.imageDataUrl.length : 0, obj.imageDataUrl?.slice(-32) ?? '', obj.columns, obj.rows, obj.disabledPanels.join('|')].join('§')
}

export function isStageImageUrlUsable(url?: string) {
  return Boolean(url && (url.startsWith('data:') || url.startsWith('blob:')))
}

function paintPanelGrid(ctx: CanvasRenderingContext2D, width: number, height: number, columns: number, rows: number) {
  ctx.strokeStyle = 'rgba(140, 210, 220, 0.22)'
  ctx.lineWidth = Math.max(1, width / 1600)
  for (let col = 1; col < columns; col += 1) {
    const x = (col / columns) * width
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke()
  }
  for (let row = 1; row < rows; row += 1) {
    const y = (row / rows) * height
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke()
  }
}

function paintFallbackCalibration(ctx: CanvasRenderingContext2D, width: number, height: number, obj: StageScreenObject) {
  const grad = ctx.createLinearGradient(0, 0, 0, height)
  grad.addColorStop(0, '#12323b')
  grad.addColorStop(1, '#0a1b21')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, width, height)
  paintPanelGrid(ctx, width, height, obj.columns, obj.rows)

  const barHeight = Math.max(6, height * 0.06)
  const bars = ['#f8fafc', '#facc15', '#22c55e', '#06b6d4', '#3b82f6', '#a855f7', '#ef4444', '#111827']
  bars.forEach((color, index) => {
    ctx.fillStyle = color
    ctx.fillRect((index / bars.length) * width, height - barHeight, width / bars.length + 1, barHeight)
  })

  ctx.fillStyle = '#e8fbf7'
  ctx.textBaseline = 'top'
  const titleSize = Math.max(14, Math.min(width * 0.05, height * 0.12))
  ctx.font = `600 ${titleSize}px "Segoe UI", system-ui, sans-serif`
  ctx.fillText(obj.label, width * 0.04, height * 0.06)
  ctx.fillStyle = '#8fd9d1'
  const metaSize = Math.max(10, titleSize * 0.52)
  ctx.font = `500 ${metaSize}px "Segoe UI", system-ui, sans-serif`
  ctx.fillText(`${obj.columns} × ${obj.rows} cabinets · ${obj.widthM.toFixed(2)} × ${obj.heightM.toFixed(2)} m`, width * 0.04, height * 0.06 + titleSize * 1.35)
  ctx.fillStyle = '#4d7f86'
  ctx.font = `500 ${metaSize * 0.86}px "Segoe UI", system-ui, sans-serif`
  ctx.fillText('NO PIXELMAP ARTWORK — CALIBRATION PATTERN', width * 0.04, height * 0.06 + titleSize * 2.4)
}

function paintDisabledPanels(ctx: CanvasRenderingContext2D, width: number, height: number, obj: StageScreenObject) {
  if (obj.disabledPanels.length === 0) return
  const panelW = width / obj.columns
  const panelH = height / obj.rows
  for (const panel of obj.disabledPanels) {
    const [col, row] = panel.split(',').map(Number)
    if (!Number.isFinite(col) || !Number.isFinite(row)) continue
    const x = col * panelW
    const y = row * panelH
    ctx.save()
    ctx.fillStyle = 'rgba(8, 12, 16, 0.93)'
    ctx.fillRect(x, y, panelW, panelH)
    ctx.strokeStyle = 'rgba(70, 92, 104, 0.55)'
    ctx.lineWidth = Math.max(1, panelW / 90)
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + panelW, y + panelH); ctx.moveTo(x + panelW, y); ctx.lineTo(x, y + panelH); ctx.stroke()
    ctx.restore()
  }
}

function createLedTexture(canvas: HTMLCanvasElement) {
  const texture = new THREE.CanvasTexture(canvas)
  texture.flipY = true
  texture.colorSpace = THREE.SRGBColorSpace
  texture.premultiplyAlpha = false
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  return texture
}

export function acquireStageTexture(obj: StageScreenObject, onReady?: () => void): THREE.Texture {
  const key = textureKey(obj)
  const cached = TEXTURE_CACHE.get(key)
  if (cached) return cached

  const width = Math.min(2048, Math.max(512, obj.columns * 96))
  const height = Math.min(2048, Math.max(256, Math.round(width * (obj.heightM / Math.max(0.01, obj.widthM)))))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')

  const texture = createLedTexture(canvas)
  TEXTURE_CACHE.set(key, texture)
  if (!ctx) return texture

  const paint = (artwork?: HTMLImageElement) => {
    ctx.clearRect(0, 0, width, height)
    if (artwork) {
      ctx.fillStyle = '#050709'
      ctx.fillRect(0, 0, width, height)
      const scale = Math.max(width / artwork.naturalWidth, height / artwork.naturalHeight)
      const drawW = artwork.naturalWidth * scale
      const drawH = artwork.naturalHeight * scale
      ctx.drawImage(artwork, (width - drawW) / 2, (height - drawH) / 2, drawW, drawH)
    } else {
      paintFallbackCalibration(ctx, width, height, obj)
    }
    paintDisabledPanels(ctx, width, height, obj)
    texture.needsUpdate = true
  }

  const url = obj.imageDataUrl
  if (!isStageImageUrlUsable(url)) { paint(); return texture }

  const sourceKey = url as string
  const existing = IMAGE_CACHE.get(sourceKey)
  if (existing?.complete && existing.naturalWidth > 0) { paint(existing); return texture }
  if (existing) {
    existing.addEventListener('load', () => { paint(existing); onReady?.() }, { once: true })
    return texture
  }
  if (PENDING.has(sourceKey)) { paint(); return texture }

  PENDING.add(sourceKey)
  const image = new Image()
  image.onload = () => {
    IMAGE_CACHE.set(sourceKey, image)
    PENDING.delete(sourceKey)
    paint(image)
    onReady?.()
  }
  image.onerror = () => { PENDING.delete(sourceKey); paint() }
  image.src = sourceKey
  paint()
  return texture
}

type Facet = { x: number; z: number; angle: number }

export function computeWallFacets(widthM: number, curveDeg: number, columns: number): Facet[] {
  const segments = Math.max(1, Math.round(columns))
  const half = widthM / 2
  if (Math.abs(curveDeg) < 0.5) {
    return Array.from({ length: segments + 1 }, (_, i) => {
      const t = i / segments
      return { x: -half + widthM * t, z: 0, angle: 0 }
    })
  }
  const radius = widthM / (Math.abs(curveDeg) * Math.PI / 180)
  const sign = Math.sign(curveDeg)
  return Array.from({ length: segments + 1 }, (_, i) => {
    const arc = (i / segments - 0.5) * (curveDeg * Math.PI / 180)
    return { x: radius * Math.sin(arc), z: sign * (radius - radius * Math.cos(arc)), angle: arc }
  })
}

function buildFaceGeometry(widthM: number, heightM: number, curveDeg: number, columns: number): THREE.BufferGeometry {
  const facets = computeWallFacets(widthM, curveDeg, columns)
  const halfHeight = heightM / 2
  const geometry = new THREE.BufferGeometry()
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  facets.forEach((facet, i) => {
    const u = i / (facets.length - 1)
    positions.push(facet.x, -halfHeight, facet.z, facet.x, halfHeight, facet.z)
    uvs.push(u, 0, u, 1)
    if (i < facets.length - 1) {
      const a = i * 2
      // Counter-clockwise seen from +Z so the LED face is front-facing toward the audience.
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    }
  })
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function buildSeamGeometry(widthM: number, heightM: number, curveDeg: number, columns: number, rows: number): THREE.BufferGeometry {
  const facets = computeWallFacets(widthM, curveDeg, columns)
  const halfHeight = heightM / 2
  const points: number[] = []
  const columnsCount = columns
  for (let col = 1; col < columnsCount; col += 1) {
    const facet = facets[col]
    if (!facet) continue
    points.push(facet.x, -halfHeight, facet.z, facet.x, halfHeight, facet.z)
  }
  for (let row = 1; row < rows; row += 1) {
    const y = -halfHeight + (heightM * row) / rows
    for (let i = 0; i < facets.length - 1; i += 1) {
      points.push(facets[i].x, y, facets[i].z, facets[i + 1].x, y, facets[i + 1].z)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  return geometry
}

export function buildStageScreenMesh(obj: StageScreenObject, strip: { shading: StageShadingMode; showSeams: boolean; selected: boolean; emissive: number }, options: { onTextureReady?: () => void } = {}): THREE.Group {
  return buildStageScreen(obj, strip, options)
}

export function buildStageScreen(obj: StageScreenObject, strip: MeshBuildOptions, options: { onTextureReady?: () => void } = {}): THREE.Group {
  const group = new THREE.Group()
  group.name = 'LED Screen · ' + obj.label
  group.userData.stageObjectId = obj.id

  const texture = acquireStageTexture(obj, options.onTextureReady ?? strip.onTextureReady)
  const wireframe = strip.shading === 'wireframe'
  const isSolid = strip.shading === 'solid'

  const faceMaterial = new THREE.MeshStandardMaterial({
    map: isSolid ? null : texture,
    color: isSolid ? '#3a4b55' : '#ffffff',
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: isSolid ? null : texture,
    emissiveIntensity: isSolid ? 0.04 : Math.max(0, strip.emissive) * 0.55,
    roughness: isSolid ? 0.62 : 0.4,
    metalness: 0.12,
    wireframe,
    side: THREE.FrontSide,
  })

  const face = new THREE.Mesh(buildFaceGeometry(obj.widthM, obj.heightM, obj.curveDeg, obj.columns), faceMaterial)
  face.position.z = 0.004
  face.renderOrder = 2
  group.add(face)

  const chassisMaterial = new THREE.MeshStandardMaterial({ color: '#12181d', metalness: 0.72, roughness: 0.5, wireframe })
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(obj.widthM, obj.heightM, Math.max(0.06, obj.depthM)), chassisMaterial)
  chassis.position.z = -Math.max(0.06, obj.depthM) / 2 - 0.004
  group.add(chassis)

  const frameMaterial = new THREE.MeshStandardMaterial({ color: '#1f2a31', metalness: 0.6, roughness: 0.55, wireframe })
  const railThickness = Math.min(0.12, Math.max(0.03, obj.heightM * 0.012))
  const top = new THREE.Mesh(new THREE.BoxGeometry(obj.widthM, railThickness, Math.max(0.08, obj.depthM * 0.8)), frameMaterial)
  top.position.set(0, obj.heightM / 2 - railThickness / 2, -0.02)
  group.add(top)
  const bottom = top.clone()
  bottom.position.y = -obj.heightM / 2 + railThickness / 2
  group.add(bottom)

  if (strip.showSeams) {
    const seamMaterial = new THREE.LineBasicMaterial({ color: SEAM_COLOR, transparent: true, opacity: 0.85 })
    group.add(new THREE.LineSegments(buildSeamGeometry(obj.widthM, obj.heightM, obj.curveDeg, obj.columns, obj.rows), seamMaterial))
  }

  if (strip.selected) {
    const outlineColor = obj.locked ? LOCKED_COLOR : SELECTION_COLOR
    const outline = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(obj.widthM + 0.05, obj.heightM + 0.05, Math.max(0.08, obj.depthM) + 0.05)),
      new THREE.LineBasicMaterial({ color: outlineColor, linewidth: 2 }),
    )
    outline.position.z = -Math.max(0.08, obj.depthM) / 2
    outline.renderOrder = 3
    group.add(outline)
  }

  group.position.set(...obj.position)
  group.rotation.set(...obj.rotationDeg.map(THREE.MathUtils.degToRad) as [number, number, number])
  group.scale.set(...obj.scale)
  group.visible = obj.visible
  return group
}

export function disposeStageTexture(texture: THREE.Texture) {
  for (const [key, value] of TEXTURE_CACHE.entries()) {
    if (value === texture) { TEXTURE_CACHE.delete(key); break }
  }
  texture.dispose()
}

// Cached LED textures are shared between meshes and owned by TEXTURE_CACHE, so they are
// deliberately left alone here; disposeStageTexture / disposeStageTextureCache reclaims them.
export function disposeObject3D(root: THREE.Object3D) {
  root.traverse((node) => {
    const mesh = node as THREE.Mesh
    mesh.geometry?.dispose()
    const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []
    materials.forEach((material) => material.dispose())
  })
}

export function disposeStageTextureCache() {
  for (const texture of TEXTURE_CACHE.values()) texture.dispose()
  TEXTURE_CACHE.clear()
  IMAGE_CACHE.clear()
  PENDING.clear()
}
