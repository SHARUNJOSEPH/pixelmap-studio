import * as THREE from 'three'
import type { StageEnvironmentSettings, StageScreenObject } from '../../domain/stage/stage-3d-model'

const AXIS_X = '#ff3352'
const AXIS_Y = '#8bdc00'
const AXIS_Z = '#2890ff'
export const PERFORMER_HEIGHT_M = 1.75

export type EnvironmentBuildOptions = {
  settings: StageEnvironmentSettings
  screens: StageScreenObject[]
}

function makeGrid(settings: StageEnvironmentSettings) {
  const extent = Math.max(settings.deckWidthM, settings.deckDepthM) * 2.2
  const step = Math.max(0.25, settings.gridSizeM)
  const divisions = Math.max(4, Math.round(extent / step))
  const grid = new THREE.GridHelper(extent, divisions, '#38545a', '#20323a')
  const material = grid.material as THREE.Material | THREE.Material[]
  const apply = (m: THREE.Material) => { m.transparent = true; m.opacity = 0.55 }
  if (Array.isArray(material)) material.forEach(apply); else apply(material)
  return grid
}

function makeOriginAxes(length: number) {
  const group = new THREE.Group()
  group.name = 'Origin Axes'
  const axes: Array<[number, number, number, string]> = [
    [length, 0, 0, AXIS_X],
    [0, length, 0, AXIS_Y],
    [0, 0, length, AXIS_Z],
  ]
  for (const [x, y, z, color] of axes) {
    const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.002, 0), new THREE.Vector3(x, y, z)])
    group.add(new THREE.Line(geometry, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 })))
  }
  return group
}

function makeDeck(settings: StageEnvironmentSettings) {
  const group = new THREE.Group()
  group.name = 'Stage Deck'
  const h = Math.max(0.05, settings.deckHeightM)
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(settings.deckWidthM, h, settings.deckDepthM),
    new THREE.MeshStandardMaterial({ color: '#151b20', roughness: 0.86, metalness: 0.12 }),
  )
  body.position.y = -h / 2
  group.add(body)

  const trimThickness = Math.min(0.06, h * 0.25)
  const trimMaterial = new THREE.MeshStandardMaterial({ color: '#39474f', metalness: 0.8, roughness: 0.32 })
  const edgeGeoX = new THREE.BoxGeometry(settings.deckWidthM + 0.04, trimThickness, 0.05)
  const edgeGeoZ = new THREE.BoxGeometry(0.05, trimThickness, settings.deckDepthM + 0.04)
  const front = new THREE.Mesh(edgeGeoX, trimMaterial)
  front.position.set(0, -trimThickness / 2, settings.deckDepthM / 2)
  group.add(front)
  const back = front.clone(); back.position.z = -settings.deckDepthM / 2; group.add(back)
  const left = new THREE.Mesh(edgeGeoZ, trimMaterial)
  left.position.set(-settings.deckWidthM / 2, -trimThickness / 2, 0)
  group.add(left)
  const right = left.clone(); right.position.x = settings.deckWidthM / 2; group.add(right)
  return group
}

function makeTruss(settings: StageEnvironmentSettings, screens: StageScreenObject[]) {
  const group = new THREE.Group()
  group.name = 'Overhead Truss'
  const height = Math.max(3, settings.trussHeightM)
  const spanWidth = settings.deckWidthM
  const spanDepth = settings.deckDepthM
  const trussMaterial = new THREE.MeshStandardMaterial({ color: '#58666e', metalness: 0.85, roughness: 0.35 })
  const chord = 0.06

  const buildTrussBar = (length: number, alongX: boolean) => {
    const bar = new THREE.Group()
    const chordGeo = alongX
      ? new THREE.BoxGeometry(length, chord, chord)
      : new THREE.BoxGeometry(chord, chord, length)
    for (const dx of [-0.16, 0.16]) for (const dy of [-0.16, 0.16]) {
      const piece = new THREE.Mesh(chordGeo, trussMaterial)
      if (alongX) piece.position.set(0, dy, dx); else piece.position.set(dx, dy, 0)
      bar.add(piece)
    }
    const braceCount = Math.max(4, Math.round(length / 0.4))
    const braceGeo = new THREE.BoxGeometry(0.02, 0.02, 1)
    for (let i = 0; i < braceCount; i += 1) {
      const t = (i + 0.5) / braceCount - 0.5
      const brace = new THREE.Mesh(braceGeo, trussMaterial)
      const segLen = length / braceCount
      if (alongX) {
        brace.position.set(t * length, 0, 0)
        brace.scale.set(segLen, 1, 1)
        brace.rotation.z = (i % 2 === 0 ? 1 : -1) * Math.atan2(0.32, segLen)
        brace.rotation.y = Math.PI / 2
      } else {
        brace.position.set(0, 0, t * length)
        brace.scale.set(1, 1, segLen)
        brace.rotation.x = (i % 2 === 0 ? 1 : -1) * Math.atan2(0.32, segLen)
      }
      bar.add(brace)
    }
    return bar
  }

  const front = buildTrussBar(spanWidth, true); front.position.set(0, height, spanDepth / 2); group.add(front)
  const back = buildTrussBar(spanWidth, true); back.position.set(0, height, -spanDepth / 2); group.add(back)
  const left = buildTrussBar(spanDepth, false); left.position.set(-spanWidth / 2, height, 0); group.add(left)
  const right = buildTrussBar(spanDepth, false); right.position.set(spanWidth / 2, height, 0); group.add(right)

  const cornerX = spanWidth / 2 - 0.2
  const cornerZ = spanDepth / 2 - 0.2
  const legMaterial = new THREE.MeshStandardMaterial({ color: '#3f4b52', metalness: 0.7, roughness: 0.45 })
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, height, 10), legMaterial)
    leg.position.set(sx * cornerX, height / 2, sz * cornerZ)
    group.add(leg)
  }

  const hoistMaterial = new THREE.LineBasicMaterial({ color: '#8a949a', transparent: true, opacity: 0.75 })
  for (const screen of screens) {
    if (!screen.visible) continue
    const topY = screen.position[1] + (screen.heightM * screen.scale[1]) / 2
    if (topY < 0.05) continue
    const width = screen.widthM * screen.scale[0]
    const z = screen.position[2] - screen.depthM / 2
    for (const side of [-1, 1]) {
      const x = screen.position[0] + side * width * 0.32
      const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, topY, z), new THREE.Vector3(x, height, z)])
      group.add(new THREE.Line(geometry, hoistMaterial))
      const motor = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.16), new THREE.MeshStandardMaterial({ color: '#c9a227', metalness: 0.6, roughness: 0.4 }))
      motor.position.set(x, height - 0.12, z)
      group.add(motor)
    }
  }
  return group
}

function makePerformer(x: number, z: number) {
  const group = new THREE.Group()
  group.name = 'Performer Scale Reference'
  const material = new THREE.MeshStandardMaterial({ color: '#2c3a44', metalness: 0.15, roughness: 0.75 })
  const accent = new THREE.MeshStandardMaterial({ color: '#4f6270', metalness: 0.2, roughness: 0.6 })
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 16), accent)
  head.position.y = PERFORMER_HEIGHT_M - 0.13
  group.add(head)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.62, 8, 16), material)
  torso.position.y = 1.12
  group.add(torso)
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.55, 6, 10), material)
    arm.position.set(side * 0.2, 1.14, 0)
    arm.rotation.z = side * 0.12
    group.add(arm)
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.62, 6, 10), material)
    leg.position.set(side * 0.09, 0.45, 0)
    group.add(leg)
  }
  group.position.set(x, 0, z)
  return group
}

function makeLights(settings: StageEnvironmentSettings) {
  const group = new THREE.Group()
  group.name = 'Studio Lights'
  const ambient = Math.max(0, settings.ambientIntensity)
  group.add(new THREE.HemisphereLight('#cfe6ee', '#16222a', ambient * 1.35))
  const key = new THREE.DirectionalLight('#fff4e6', 2.1)
  key.position.set(6, 11, 7)
  group.add(key)
  const fill = new THREE.DirectionalLight('#9fd3ff', 0.75)
  fill.position.set(-8, 5, -6)
  group.add(fill)
  const rim = new THREE.DirectionalLight('#ffd9a8', 0.55)
  rim.position.set(0, 4, -12)
  group.add(rim)
  return group
}

export function buildStageEnvironment({ settings, screens }: EnvironmentBuildOptions): THREE.Group {
  const group = new THREE.Group()
  group.name = 'Stage Environment'
  if (settings.showGrid) group.add(makeGrid(settings))
  group.add(makeOriginAxes(Math.max(2.5, settings.deckWidthM * 0.35)))
  if (settings.showStageDeck) group.add(makeDeck(settings))
  if (settings.showTrussRig) group.add(makeTruss(settings, screens))
  if (settings.showScaleFigure) group.add(makePerformer(-settings.deckWidthM * 0.22, settings.deckDepthM * 0.16))
  group.add(makeLights(settings))
  return group
}

export function disposeEnvironment(root: THREE.Object3D) {
  root.traverse((node) => {
    const mesh = node as THREE.Mesh
    mesh.geometry?.dispose()
    const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []
    materials.forEach((material) => material.dispose())
  })
}
