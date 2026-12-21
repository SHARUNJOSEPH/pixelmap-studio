import type { MergedPanelSpan } from '../../domain/project/project-commands'
import type { PixelMapCanvasModel } from './pixel-map-canvas-model'
import { resolveTileAt, resolveTilesFromKeys } from './tile-layout'

export type LengthUnit = 'meter' | 'cm' | 'mm' | 'feet'
export type NumberingFormat = '1,1' | '1,A' | '1,2,3,4'
export type NumberingPosition = 'top-left' | 'center' | 'top-right'
export type SpecificationFormat = 'single-line' | 'multi-line'
export type TopologyPresetId = 's-lr' | 's-rl' | 's-td' | 's-dt' | 's-lr-mirror' | 's-rl-mirror' | 's-td-mirror' | 's-dt-mirror'

export type GridCellCoord = {
  col: number
  row: number
}

export type DrawnLine = {
  x1: number
  y1: number
  x2: number
  y2: number
  color: string
  width: number
  arrowStart: boolean
  arrowEnd: boolean
  startNumber?: number
  portNumber?: number
  processorIndex?: number
  badgeLabel?: string
  panelKeys?: string[]
  dashed?: boolean
  isContinuityLink?: boolean
  alpha?: number
  autoLinked?: boolean
}

export type SelectionGrid = {
  startRow: number
  startCol: number
  endRow: number
  endCol: number
}

export type PixelMapAppearance = {
  color1: string
  color2: string
  isColor2Brighter: boolean
  outlineEnabled: boolean
  outlineColor: string
  outlineSize: number
  rasterEnabled: boolean
  rasterColor: string
  rasterSize: number
  circleEffectEnabled: boolean
  circleEffectColor: string
  circleEffectSize: number
  circleEffectThickness: number
  crossLineEffectEnabled: boolean
  crossLineColor: string
  crossLineSize: number
  invertColorsEnabled: boolean
  grayscaleEnabled: boolean
  autoContrast?: boolean
  numberingEnabled: boolean
  numberingFormat: NumberingFormat
  numberingPosition: NumberingPosition
  numberingSize: number
  numberingColor: string
  customTextEnabled: boolean
  customText: string
  customTextSize: number
  customTextColor: string
  customTextBgEnabled: boolean
  customTextBgColor: string
  customTextBgOpacity: number
  customTextX: number | null
  customTextY: number | null
  specificationEnabled: boolean
  specificationFormat: SpecificationFormat
  oneLineText: string
  specificationBgEnabled: boolean
  specificationBgColor: string
  specificationSize: number
  specificationColor: string
  specificationX: number
  specificationY: number | null
}

export type PixelMapColorProfile = {
  id: string
  name: string
  color1: string
  color2: string
  outlineColor: string
  numberingColor: string
  guideColor: string
}

export const PIXEL_MAP_COLOR_PROFILES: readonly PixelMapColorProfile[] = [
  { id: 'studio-cobalt', name: 'Studio Cobalt', color1: '#4a90e2', color2: '#7ab4f5', outlineColor: '#0f172a', numberingColor: '#0f172a', guideColor: '#ffffff' },
  { id: 'sky-broadcast', name: 'Sky Broadcast', color1: '#2894d8', color2: '#6dc2f2', outlineColor: '#0f172a', numberingColor: '#0f172a', guideColor: '#ffffff' },
  { id: 'steel-blue', name: 'Steel Blue Slate', color1: '#648ba8', color2: '#a6bfd2', outlineColor: '#0f172a', numberingColor: '#0f172a', guideColor: '#ffffff' },
  { id: 'teal-breeze', name: 'Teal Breeze', color1: '#26a69a', color2: '#76d6cc', outlineColor: '#0f172a', numberingColor: '#0f172a', guideColor: '#ffffff' },
  { id: 'mint-meadow', name: 'Mint Meadow', color1: '#2ea86f', color2: '#7ee0b0', outlineColor: '#0f172a', numberingColor: '#0f172a', guideColor: '#ffffff' },
  { id: 'kelly-emerald', name: 'Kelly Emerald', color1: '#28a846', color2: '#82d88f', outlineColor: '#0f172a', numberingColor: '#0f172a', guideColor: '#ffffff' },
  { id: 'olive-sage', name: 'Olive Sage', color1: '#73923e', color2: '#b1c984', outlineColor: '#0f172a', numberingColor: '#0f172a', guideColor: '#ffffff' },
  { id: 'royal-lavender', name: 'Royal Lavender', color1: '#8874e6', color2: '#c1b4f5', outlineColor: '#0f172a', numberingColor: '#0f172a', guideColor: '#ffffff' },
  { id: 'orchid-lilac', name: 'Orchid Lilac', color1: '#9c6bd6', color2: '#ccaee9', outlineColor: '#0f172a', numberingColor: '#0f172a', guideColor: '#ffffff' },
  { id: 'plum-mauve', name: 'Plum Mauve', color1: '#aa748b', color2: '#d7b2c2', outlineColor: '#0f172a', numberingColor: '#0f172a', guideColor: '#ffffff' },
  { id: 'rosewood-berry', name: 'Rosewood Berry', color1: '#d65c85', color2: '#f0adc2', outlineColor: '#0f172a', numberingColor: '#0f172a', guideColor: '#ffffff' },
  { id: 'coral-punch', name: 'Coral Punch', color1: '#e05848', color2: '#f49e94', outlineColor: '#0f172a', numberingColor: '#0f172a', guideColor: '#ffffff' },
  { id: 'sunset-tangerine', name: 'Sunset Tangerine', color1: '#e87a24', color2: '#f7b579', outlineColor: '#0f172a', numberingColor: '#0f172a', guideColor: '#ffffff' },
  { id: 'warm-amber', name: 'Warm Amber Gold', color1: '#d68910', color2: '#f1c164', outlineColor: '#0f172a', numberingColor: '#0f172a', guideColor: '#ffffff' },
  { id: 'blue-amber', name: 'Blue & Amber Classic', color1: '#3b8be3', color2: '#f4a62a', outlineColor: '#0f172a', numberingColor: '#0f172a', guideColor: '#ffffff' },
  { id: 'cool-slate', name: 'Cool Architectural Slate', color1: '#7389a1', color2: '#b8c7d7', outlineColor: '#0f172a', numberingColor: '#0f172a', guideColor: '#ffffff' },
] as const

export const PALETTE_COLORS = PIXEL_MAP_COLOR_PROFILES.map((profile) => profile.color1)

export const TOPOLOGY_PRESETS: Array<{ id: TopologyPresetId; label: string; paths: string[]; start: [number, number]; end: [number, number] }> = [
  { id: 's-lr', label: 'Serpentine Left-to-Right (Top)', paths: ['M3 5 L21 5', 'M21 5 L21 12', 'M21 12 L3 12', 'M3 12 L3 19', 'M3 19 L21 19'], start: [3, 5], end: [21, 19] },
  { id: 's-rl', label: 'Serpentine Right-to-Left (Top)', paths: ['M21 5 L3 5', 'M3 5 L3 12', 'M3 12 L21 12', 'M21 12 L21 19', 'M21 19 L3 19'], start: [21, 5], end: [3, 19] },
  { id: 's-td', label: 'Serpentine Top-to-Bottom (Left)', paths: ['M5 3 L5 21', 'M5 21 L12 21', 'M12 21 L12 3', 'M12 3 L19 3', 'M19 3 L19 21'], start: [5, 3], end: [19, 21] },
  { id: 's-dt', label: 'Serpentine Bottom-to-Top (Left)', paths: ['M5 21 L5 3', 'M5 3 L12 3', 'M12 3 L12 21', 'M12 21 L19 21', 'M19 21 L19 3'], start: [5, 21], end: [19, 3] },
  { id: 's-lr-mirror', label: 'Serpentine Left-to-Right (Bottom)', paths: ['M3 19 L21 19', 'M21 19 L21 12', 'M21 12 L3 12', 'M3 12 L3 5', 'M3 5 L21 5'], start: [3, 19], end: [21, 5] },
  { id: 's-rl-mirror', label: 'Serpentine Right-to-Left (Bottom)', paths: ['M21 19 L3 19', 'M3 19 L3 12', 'M3 12 L21 12', 'M21 12 L21 5', 'M21 5 L3 5'], start: [21, 19], end: [3, 5] },
  { id: 's-td-mirror', label: 'Serpentine Top-to-Bottom (Right)', paths: ['M19 3 L19 21', 'M19 21 L12 21', 'M12 21 L12 3', 'M12 3 L5 3', 'M5 3 L5 21'], start: [19, 3], end: [5, 21] },
  { id: 's-dt-mirror', label: 'Serpentine Bottom-to-Top (Right)', paths: ['M19 21 L19 3', 'M19 3 L12 3', 'M12 3 L12 21', 'M12 21 L5 21', 'M5 21 L5 3'], start: [19, 21], end: [5, 3] },
]

export const UNIT_SUFFIX: Record<LengthUnit, string> = {
  meter: 'm',
  cm: 'cm',
  mm: 'mm',
  feet: 'ft',
}

export function metersToUnit(meters: number, unit: LengthUnit): number {
  if (unit === 'cm') return meters * 100
  if (unit === 'mm') return meters * 1000
  if (unit === 'feet') return meters * 3.28084
  return meters
}

export function unitToMeters(value: number, unit: LengthUnit): number {
  if (unit === 'cm') return value / 100
  if (unit === 'mm') return value / 1000
  if (unit === 'feet') return value / 3.28084
  return value
}

export function formatUnitValue(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, '')
}

export function adjustColorBrightness(hex: string, factor = 0.5): string {
  const rgb = hexToRgb(hex)
  if (!rgb) return hex
  const p = Math.max(0, Math.min(1, factor))
  return rgbToHex(
    rgb[0] + (255 - rgb[0]) * p,
    rgb[1] + (255 - rgb[1]) * p,
    rgb[2] + (255 - rgb[2]) * p,
  )
}

export function relativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex)
  if (!rgb) return 0.5
  const linear = rgb.map((channel) => {
    const s = channel / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
}

export function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA)
  const lumB = relativeLuminance(hexB)
  const lighter = Math.max(lumA, lumB)
  const darker = Math.min(lumA, lumB)
  return (lighter + 0.05) / (darker + 0.05)
}

export function resolveReadableInk(backgroundHex: string, preferredHex: string, minContrast = 3.2): string {
  if (contrastRatio(preferredHex, backgroundHex) >= minContrast) return preferredHex
  const lightCandidate = '#f8fafc'
  const darkCandidate = '#0f172a'
  return contrastRatio(lightCandidate, backgroundHex) >= contrastRatio(darkCandidate, backgroundHex)
    ? lightCandidate
    : darkCandidate
}

/** Derive a balanced checkerboard companion tone in the exact same hue family without darkening into mud. */
export function deriveCompanionTileColor(hex: string): string {
  const rgb = hexToRgb(hex)
  if (!rgb) return hex
  const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2])
  const lum = relativeLuminance(hex)
  let nextL: number
  if (lum >= 0.48) {
    nextL = Math.max(0.28, l - 0.12)
  } else if (lum < 0.18) {
    nextL = l < 0.34 ? Math.min(0.45, l + 0.10) : Math.min(0.60, l + 0.07)
  } else {
    nextL = Math.min(0.84, l + 0.12)
  }
  const [nr, ng, nb] = hslToRgb(h, s, nextL)
  return rgbToHex(nr, ng, nb)
}

function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return null
  return [parseInt(clean.slice(0, 2), 16), parseInt(clean.slice(2, 4), 16), parseInt(clean.slice(4, 6), 16)]
}

function rgbToHex(r: number, g: number, b: number): string {
  const clampByte = (value: number) => Math.max(0, Math.min(255, Math.round(value)))
  return `#${clampByte(r).toString(16).padStart(2, '0')}${clampByte(g).toString(16).padStart(2, '0')}${clampByte(b).toString(16).padStart(2, '0')}`
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h: number
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0)
  else if (max === gn) h = (bn - rn) / d + 2
  else h = (rn - gn) / d + 4
  return [(h * 60) % 360, s, l]
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue = ((h % 360) + 360) % 360
  if (s === 0) {
    const v = Math.round(l * 255)
    return [v, v, v]
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const hueToChannel = (tInput: number) => {
    let t = tInput
    if (t < 0) t += 1
    if (t > 1) t -= 1
    if (t < 1 / 6) return p + (q - p) * 6 * t
    if (t < 1 / 2) return q
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
    return p
  }
  return [
    Math.round(hueToChannel(hue / 360 + 1 / 3) * 255),
    Math.round(hueToChannel(hue / 360) * 255),
    Math.round(hueToChannel(hue / 360 - 1 / 3) * 255),
  ]
}

export function deriveMergedTilePair(color1: string, color2: string): [string, string] {
  const rgb1 = hexToRgb(color1)
  const rgb2 = hexToRgb(color2)
  if (!rgb1) return [color1, color2]
  const [h1, s1, l1] = rgbToHsl(rgb1[0], rgb1[1], rgb1[2])
  const [, s2, l2] = rgb2 ? rgbToHsl(rgb2[0], rgb2[1], rgb2[2]) : [h1, s1, l1]
  const isAchromatic = s1 < 0.08 && s2 < 0.08
  const targetSat = isAchromatic ? 0 : Math.min(0.86, Math.max(0.24, Math.max(s1, s2)))
  const minL = Math.min(l1, l2)
  const maxL = Math.max(l1, l2)

  // Use richer, deeper tones when normal tiles are mid-to-bright (avoid chalky washed-out pastels);
  // lift cleanly into crisp mid-tones when normal tiles are dark.
  let mergedL0: number
  let mergedL1: number
  if (minL >= 0.36) {
    mergedL1 = Math.max(0.28, minL - 0.13)
    mergedL0 = Math.max(0.17, mergedL1 - 0.11)
  } else {
    mergedL0 = Math.min(0.62, maxL + 0.12)
    mergedL1 = Math.min(0.73, mergedL0 + 0.11)
  }
  const c0 = hslToRgb(h1, targetSat, mergedL0)
  const c1 = hslToRgb(h1, targetSat, mergedL1)
  return [rgbToHex(c0[0], c0[1], c0[2]), rgbToHex(c1[0], c1[1], c1[2])]
}

export function adjustMergedTileColor(hex: string, colSpan: number, rowSpan: number, profileColors: string[] = []): string {
  if (colSpan <= 1 && rowSpan <= 1) return hex
  if (profileColors.length >= 2) {
    const [pair0, pair1] = deriveMergedTilePair(profileColors[0], profileColors[1])
    return hex.toLowerCase() === profileColors[0].toLowerCase() ? pair0 : pair1
  }
  const [pair0, pair1] = deriveMergedTilePair(hex, hex)
  return colSpan > rowSpan ? pair0 : pair1
}

export function assignMergedTileParities(panels: PixelMapCanvasModel['panels']): Map<string, 0 | 1> {
  const merged = panels
    .filter((panel) => panel.enabled && (panel.colSpan > 1 || panel.rowSpan > 1))
    .sort((a, b) => a.row - b.row || a.column - b.column)
  const parityMap = new Map<string, 0 | 1>()
  const panelByKey = new Map(merged.map((panel) => [panel.key, panel]))

  const touches = (a: PixelMapCanvasModel['panels'][number], b: PixelMapCanvasModel['panels'][number]) => {
    const touchesHorizontally = (a.column + a.colSpan === b.column || b.column + b.colSpan === a.column)
      && a.row < b.row + b.rowSpan
      && b.row < a.row + a.rowSpan
    const touchesVertically = (a.row + a.rowSpan === b.row || b.row + b.rowSpan === a.row)
      && a.column < b.column + b.colSpan
      && b.column < a.column + a.colSpan
    return touchesHorizontally || touchesVertically
  }

  for (const panel of merged) {
    const baseParity = ((Math.floor(panel.column / panel.colSpan) + Math.floor(panel.row / panel.rowSpan)) % 2) as 0 | 1
    let conflicts0 = 0
    let conflicts1 = 0
    for (const [key, assignedParity] of parityMap) {
      const other = panelByKey.get(key)
      if (!other || !touches(panel, other)) continue
      if (assignedParity === 0) conflicts0 += 1
      else conflicts1 += 1
    }
    const chosen: 0 | 1 = conflicts0 === conflicts1 ? baseParity : (conflicts0 < conflicts1 ? 0 : 1)
    parityMap.set(panel.key, chosen)
  }
  return parityMap
}

export function createDefaultAppearance(screenName = 'Main wall'): PixelMapAppearance {
  const defaultProfile = PIXEL_MAP_COLOR_PROFILES[0]
  return {
    color1: defaultProfile.color1,
    color2: defaultProfile.color2,
    isColor2Brighter: true,
    outlineEnabled: true,
    outlineColor: defaultProfile.outlineColor,
    outlineSize: 2,
    rasterEnabled: false,
    rasterColor: '#000000',
    rasterSize: 1,
    circleEffectEnabled: true,
    circleEffectColor: defaultProfile.guideColor,
    circleEffectSize: 100,
    circleEffectThickness: 2,
    crossLineEffectEnabled: true,
    crossLineColor: defaultProfile.guideColor,
    crossLineSize: 2,
    invertColorsEnabled: false,
    grayscaleEnabled: false,
    autoContrast: true,
    numberingEnabled: true,
    numberingFormat: '1,1',
    numberingPosition: 'top-left',
    numberingSize: 24,
    numberingColor: defaultProfile.numberingColor,
    customTextEnabled: true,
    customText: screenName.trim() || 'Main wall',
    customTextSize: 30,
    customTextColor: '#0f172a',
    customTextBgEnabled: true,
    customTextBgColor: '#ffffff',
    customTextBgOpacity: 75,
    customTextX: null,
    customTextY: null,
    specificationEnabled: true,
    specificationFormat: 'single-line',
    oneLineText: '',
    specificationBgEnabled: true,
    specificationBgColor: '#000000',
    specificationSize: 14,
    specificationColor: '#ffffff',
    specificationX: 10,
    specificationY: null,
  }
}

function hexToRgba(hex: string, opacityPercent: number): string {
  const clean = hex.replace('#', '')
  const alpha = Math.max(0, Math.min(1, opacityPercent / 100))
  if (clean.length !== 6) return `rgba(255,255,255,${alpha})`
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return `rgba(${r},${g},${b},${alpha})`
}

export function formatPanelNumber(row: number, col: number, sequence: number, format: NumberingFormat): string {
  if (format === '1,A') {
    const colLetter = String.fromCharCode(65 + (col % 26))
    return `${row + 1},${colLetter}`
  }
  if (format === '1,2,3,4') return String(sequence)
  return `${row + 1},${col + 1}`
}

function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a
}

export function buildSpecificationLines(params: {
  widthMeters: number
  heightMeters: number
  unit: LengthUnit
  columns: number
  rows: number
  totalPanels?: number
  enabledPanels?: number
  widthPixels: number
  heightPixels: number
  oneLineText: string
  format: SpecificationFormat
}): string[] {
  const unitLabel = UNIT_SUFFIX[params.unit]
  const widthText = formatUnitValue(metersToUnit(params.widthMeters, params.unit))
  const heightText = formatUnitValue(metersToUnit(params.heightMeters, params.unit))
  const totalPanels = params.totalPanels ?? params.columns * params.rows
  const enabledPanels = params.enabledPanels ?? totalPanels
  const panelCountLabel = enabledPanels !== totalPanels
    ? `${totalPanels} total, ${enabledPanels} enabled`
    : `${totalPanels} total`
  const divisor = Math.max(1, gcd(params.widthPixels, params.heightPixels))
  const autoLines = [
    `Size: ${widthText} ${unitLabel} × ${heightText} ${unitLabel}`,
    `Panels: ${params.columns} × ${params.rows} (${panelCountLabel})`,
    `Resolution: ${params.widthPixels} × ${params.heightPixels}`,
    `Aspect Ratio: ${params.widthPixels / divisor}:${params.heightPixels / divisor}`,
  ]
  const lines: string[] = []
  if (params.oneLineText.trim()) lines.push(params.oneLineText.trim())
  if (params.format === 'single-line') lines.push(autoLines.join(' | '))
  else lines.push(...autoLines)
  return lines
}

export const TOPOLOGY_PORT_COLORS = [
  '#ff4d4f', '#22d3ee', '#facc15', '#4ade80',
  '#c084fc', '#fb923c', '#38bdf8', '#f472b6',
] as const

export function getPortColor(portNumber: number, processorIndex = 1): string {
  const safePort = Math.max(1, Math.round(portNumber))
  const safeProc = Math.max(1, Math.round(processorIndex))
  const seed = (safeProc - 1) * 8 + (safePort - 1)
  return TOPOLOGY_PORT_COLORS[seed % TOPOLOGY_PORT_COLORS.length]
}

export type SmartChainSummary = {
  portNumber: number
  panelCount: number
  pixels: number
  color: string
  processorIndex?: number
  processorName?: string
}

export type TileSelectionCapacity = {
  validKeys: string[]
  panelCount: number
  totalPixels: number
  remainingPixels: number
  utilizationPct: number
  exceedsLimit: boolean
  singlePanelPixels: number
  estimatedPanelsRemaining: number
}

export function calculateTileSelectionCapacity(params: {
  selectedKeys: string[]
  columns: number
  rows: number
  panelPxWidth: number
  panelPxHeight: number
  disabledPanels: string[]
  mergedPanels?: MergedPanelSpan[]
  maxPixelsPerPort: number
}): TileSelectionCapacity {
  const {
    selectedKeys,
    columns,
    rows,
    panelPxWidth,
    panelPxHeight,
    disabledPanels,
    mergedPanels = [],
    maxPixelsPerPort,
  } = params
  const singlePanelPixels = Math.max(1, panelPxWidth * panelPxHeight)
  const disabledSet = new Set(disabledPanels)
  const resolved = resolveTilesFromKeys(selectedKeys, columns, rows, mergedPanels)
  const validKeys: string[] = []
  let totalPixels = 0
  for (const tile of resolved) {
    if (disabledSet.has(tile.key)) continue
    validKeys.push(tile.key)
    totalPixels += tile.colSpan * tile.rowSpan * singlePanelPixels
  }
  const hasCap = maxPixelsPerPort > 0
  const remainingPixels = hasCap ? maxPixelsPerPort - totalPixels : 0
  const utilizationPct = hasCap ? Math.round((totalPixels / maxPixelsPerPort) * 100) : 0
  return {
    validKeys,
    panelCount: validKeys.length,
    totalPixels,
    remainingPixels,
    utilizationPct,
    exceedsLimit: hasCap && totalPixels > maxPixelsPerPort,
    singlePanelPixels,
    estimatedPanelsRemaining: hasCap && remainingPixels > 0 ? Math.floor(remainingPixels / singlePanelPixels) : 0,
  }
}

export function fitSelectionToPortLimit(params: {
  candidateKeys: string[]
  previousKeys: string[]
  columns: number
  rows: number
  panelPxWidth: number
  panelPxHeight: number
  disabledPanels: string[]
  mergedPanels?: MergedPanelSpan[]
  maxPixelsPerPort: number
}): { acceptedKeys: string[]; blockedCount: number; acceptedPixels: number; candidatePixels: number } {
  const {
    candidateKeys,
    previousKeys,
    columns,
    rows,
    panelPxWidth,
    panelPxHeight,
    disabledPanels,
    mergedPanels = [],
    maxPixelsPerPort,
  } = params
  const full = calculateTileSelectionCapacity({
    selectedKeys: candidateKeys,
    columns,
    rows,
    panelPxWidth,
    panelPxHeight,
    disabledPanels,
    mergedPanels,
    maxPixelsPerPort,
  })
  if (maxPixelsPerPort <= 0 || full.totalPixels <= maxPixelsPerPort) {
    return {
      acceptedKeys: full.validKeys,
      blockedCount: 0,
      acceptedPixels: full.totalPixels,
      candidatePixels: full.totalPixels,
    }
  }
  const singlePanelPixels = Math.max(1, panelPxWidth * panelPxHeight)
  const disabledSet = new Set(disabledPanels)
  const prevSet = new Set(previousKeys)
  const resolved = resolveTilesFromKeys(candidateKeys, columns, rows, mergedPanels)
    .filter((tile) => !disabledSet.has(tile.key))
  // Keep previously selected tiles first, then add new ones up to the port limit
  const prioritized = [
    ...resolved.filter((tile) => prevSet.has(tile.key)),
    ...resolved.filter((tile) => !prevSet.has(tile.key)),
  ]
  const acceptedKeys: string[] = []
  let acceptedPixels = 0
  let blockedCount = 0
  for (const tile of prioritized) {
    const px = tile.colSpan * tile.rowSpan * singlePanelPixels
    if (acceptedPixels + px <= maxPixelsPerPort) {
      acceptedKeys.push(tile.key)
      acceptedPixels += px
    } else {
      blockedCount += 1
    }
  }
  return {
    acceptedKeys,
    blockedCount,
    acceptedPixels,
    candidatePixels: full.totalPixels,
  }
}

export function traceSegmentPanelKeys(params: {
  x1: number
  y1: number
  x2: number
  y2: number
  panelPxWidth: number
  panelPxHeight: number
  columns: number
  rows: number
  disabledPanels: string[]
  mergedPanels?: MergedPanelSpan[]
}): string[] {
  const {
    x1,
    y1,
    x2,
    y2,
    panelPxWidth,
    panelPxHeight,
    columns,
    rows,
    disabledPanels,
    mergedPanels = [],
  } = params
  if (columns <= 0 || rows <= 0 || panelPxWidth <= 0 || panelPxHeight <= 0) return []
  const u1 = x1 / panelPxWidth
  const v1 = y1 / panelPxHeight
  const u2 = x2 / panelPxWidth
  const v2 = y2 / panelPxHeight
  const steps = Math.max(8, Math.ceil(Math.hypot(u2 - u1, v2 - v1) * 4))
  const disabledSet = new Set(disabledPanels)
  const seen = new Set<string>()
  const keys: string[] = []
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps
    const col = Math.max(0, Math.min(columns - 1, Math.floor(u1 + (u2 - u1) * t)))
    const row = Math.max(0, Math.min(rows - 1, Math.floor(v1 + (v2 - v1) * t)))
    const tile = resolveTileAt(col, row, mergedPanels)
    if (disabledSet.has(tile.key) || seen.has(tile.key)) continue
    seen.add(tile.key)
    keys.push(tile.key)
  }
  return keys
}

export function getTileCenterCoords(
  col: number,
  row: number,
  panelPxWidth: number,
  panelPxHeight: number,
  mergedPanels: MergedPanelSpan[] = [],
): { key: string; col: number; row: number; colSpan: number; rowSpan: number; x: number; y: number } {
  const tile = resolveTileAt(col, row, mergedPanels)
  return {
    key: tile.key,
    col: tile.col,
    row: tile.row,
    colSpan: tile.colSpan,
    rowSpan: tile.rowSpan,
    x: (tile.col + tile.colSpan / 2) * panelPxWidth,
    y: (tile.row + tile.rowSpan / 2) * panelPxHeight,
  }
}

export function appendOrthogonalTilePath(
  path: GridCellCoord[],
  next: GridCellCoord,
  mergedPanels: MergedPanelSpan[] = [],
): GridCellCoord[] {
  const targetTile = resolveTileAt(next.col, next.row, mergedPanels)
  const target: GridCellCoord = { col: targetTile.col, row: targetTile.row }
  if (path.length === 0) return [target]

  const last = path[path.length - 1]
  const lastKey = resolveTileAt(last.col, last.row, mergedPanels).key
  if (lastKey === targetTile.key) return path

  // Natural overshoot backtrack when sweeping mouse back 1 tile onto previous step
  if (path.length >= 2) {
    const prevKey = resolveTileAt(path[path.length - 2].col, path[path.length - 2].row, mergedPanels).key
    if (prevKey === targetTile.key) return path.slice(0, -1)
  }

  const visited = new Set(path.map((cell) => resolveTileAt(cell.col, cell.row, mergedPanels).key))
  if (visited.has(targetTile.key)) return path

  const prev = path.length >= 2 ? path[path.length - 2] : undefined
  const dc = target.col - last.col
  const dr = target.row - last.row
  const wasHorizontal = prev ? last.row === prev.row : Math.abs(dc) >= Math.abs(dr)
  const prevStepDx = prev ? Math.sign(last.col - prev.col) : 0
  const prevStepDy = prev ? Math.sign(last.row - prev.row) : 0

  const verticalFirst = dc !== 0 && dr !== 0
    ? (wasHorizontal
        // If pointer reverses X while shifting row (e.g. U-turn to next row), turn vertically at corner first
        ? prevStepDx !== 0 && Math.sign(dc) !== prevStepDx
        : prevStepDy === 0 || Math.sign(dr) === prevStepDy)
    : dc === 0

  const nextPath = [...path]
  let curCol = last.col
  let curRow = last.row

  const pushAxis = (axis: 'x' | 'y') => {
    const stepX = axis === 'x' ? Math.sign(target.col - curCol) : 0
    const stepY = axis === 'y' ? Math.sign(target.row - curRow) : 0
    const steps = axis === 'x' ? Math.abs(target.col - curCol) : Math.abs(target.row - curRow)
    for (let i = 0; i < steps; i += 1) {
      curCol += stepX
      curRow += stepY
      const steppedTile = resolveTileAt(curCol, curRow, mergedPanels)
      const tailKey = resolveTileAt(nextPath[nextPath.length - 1].col, nextPath[nextPath.length - 1].row, mergedPanels).key
      if (steppedTile.key === tailKey) continue
      if (visited.has(steppedTile.key)) return false
      visited.add(steppedTile.key)
      nextPath.push({ col: steppedTile.col, row: steppedTile.row })
    }
    return true
  }

  if (verticalFirst) {
    if (pushAxis('y')) pushAxis('x')
  } else {
    if (pushAxis('x')) pushAxis('y')
  }
  return nextPath
}

export function collapseTilePathToLines(params: {
  path: GridCellCoord[]
  panelPxWidth: number
  panelPxHeight: number
  mergedPanels?: MergedPanelSpan[]
  color: string
  width: number
  arrowStart: boolean
  arrowEnd: boolean
  dashed?: boolean
}): DrawnLine[] {
  const {
    path,
    panelPxWidth,
    panelPxHeight,
    mergedPanels = [],
    color,
    width,
    arrowStart,
    arrowEnd,
    dashed,
  } = params
  if (path.length === 0) return []

  const nodes = path.map((cell) => getTileCenterCoords(cell.col, cell.row, panelPxWidth, panelPxHeight, mergedPanels))
  if (nodes.length === 1) {
    return [{
      x1: nodes[0].x,
      y1: nodes[0].y,
      x2: nodes[0].x,
      y2: nodes[0].y,
      color,
      width,
      arrowStart: false,
      arrowEnd: false,
      panelKeys: [nodes[0].key],
      ...(dashed ? { dashed } : {}),
    }]
  }

  const lines: DrawnLine[] = []
  let segStartIdx = 0
  let curDirX = Math.sign(nodes[1].col - nodes[0].col)
  let curDirY = Math.sign(nodes[1].row - nodes[0].row)

  for (let i = 1; i < nodes.length - 1; i += 1) {
    const nextDirX = Math.sign(nodes[i + 1].col - nodes[i].col)
    const nextDirY = Math.sign(nodes[i + 1].row - nodes[i].row)
    if (nextDirX === curDirX && nextDirY === curDirY) continue

    const legNodes = nodes.slice(segStartIdx, i + 1)
    lines.push({
      x1: legNodes[0].x,
      y1: legNodes[0].y,
      x2: legNodes[legNodes.length - 1].x,
      y2: legNodes[legNodes.length - 1].y,
      color,
      width,
      arrowStart: segStartIdx === 0 ? arrowStart : false,
      arrowEnd,
      panelKeys: legNodes.map((n) => n.key),
      ...(dashed ? { dashed } : {}),
    })
    segStartIdx = i
    curDirX = nextDirX
    curDirY = nextDirY
  }

  const tailNodes = nodes.slice(segStartIdx)
  lines.push({
    x1: tailNodes[0].x,
    y1: tailNodes[0].y,
    x2: tailNodes[tailNodes.length - 1].x,
    y2: tailNodes[tailNodes.length - 1].y,
    color,
    width,
    arrowStart: segStartIdx === 0 ? arrowStart : false,
    arrowEnd,
    panelKeys: tailNodes.map((n) => n.key),
    ...(dashed ? { dashed } : {}),
  })
  return lines
}

export function buildTopologyLines(params: {
  topologyId: TopologyPresetId
  selection: SelectionGrid
  panelPxWidth: number
  panelPxHeight: number
  disabledPanels: string[]
  mergedPanels?: MergedPanelSpan[]
  existingLines: DrawnLine[]
  lineCounter: number
  color: string
  width: number
  useSmartPortSplit?: boolean
  maxPixelsPerPort?: number
  maxPanelsPerChain?: number
  balancePorts?: boolean
  includedPanelKeys?: string[]
  fixedPortNumber?: number
  fixedProcessorIndex?: number
  badgeLabel?: string
}): { nextLines: DrawnLine[]; nextCounter: number; chainsSummary: SmartChainSummary[] } {
  const {
    topologyId,
    selection,
    panelPxWidth,
    panelPxHeight,
    disabledPanels,
    mergedPanels = [],
    existingLines,
    lineCounter,
    color,
    width,
    useSmartPortSplit = false,
    maxPixelsPerPort,
    maxPanelsPerChain,
    balancePorts = true,
    includedPanelKeys,
    fixedPortNumber,
    fixedProcessorIndex = 1,
    badgeLabel,
  } = params
  const { startRow, startCol, endRow, endCol } = selection
  const selectionX1 = startCol * panelPxWidth
  const selectionY1 = startRow * panelPxHeight
  const selectionX2 = (endCol + 1) * panelPxWidth
  const selectionY2 = (endRow + 1) * panelPxHeight

  const linesToKeep: DrawnLine[] = []
  const linesToRemove: DrawnLine[] = []
  for (const line of existingLines) {
    const shouldRemove = fixedPortNumber !== undefined
      ? line.portNumber === fixedPortNumber && (line.processorIndex ?? 1) === fixedProcessorIndex
      : (
          line.x1 >= selectionX1 && line.x1 <= selectionX2 &&
          line.y1 >= selectionY1 && line.y1 <= selectionY2 &&
          line.x2 >= selectionX1 && line.x2 <= selectionX2 &&
          line.y2 >= selectionY1 && line.y2 <= selectionY2
        )
    if (shouldRemove) linesToRemove.push(line)
    else linesToKeep.push(line)
  }

  let effectiveCounter = lineCounter
  const numbered = linesToRemove.filter((line) => line.startNumber !== undefined)
  if (numbered.length > 0) {
    effectiveCounter = Math.min(...numbered.map((line) => line.startNumber!))
  }

  const numCols = endCol - startCol + 1
  const numRows = endRow - startRow + 1
  const points: Array<[number, number]> = []

  switch (topologyId) {
    case 's-lr':
      for (let r = 0; r < numRows; r++) {
        const absR = startRow + r
        if (r % 2 === 0) for (let c = 0; c < numCols; c++) points.push([absR, startCol + c])
        else for (let c = numCols - 1; c >= 0; c--) points.push([absR, startCol + c])
      }
      break
    case 's-rl':
      for (let r = 0; r < numRows; r++) {
        const absR = startRow + r
        if (r % 2 === 0) for (let c = numCols - 1; c >= 0; c--) points.push([absR, startCol + c])
        else for (let c = 0; c < numCols; c++) points.push([absR, startCol + c])
      }
      break
    case 's-td':
      for (let c = 0; c < numCols; c++) {
        const absC = startCol + c
        if (c % 2 === 0) for (let r = 0; r < numRows; r++) points.push([startRow + r, absC])
        else for (let r = numRows - 1; r >= 0; r--) points.push([startRow + r, absC])
      }
      break
    case 's-dt':
      for (let c = 0; c < numCols; c++) {
        const absC = startCol + c
        if (c % 2 === 0) for (let r = numRows - 1; r >= 0; r--) points.push([startRow + r, absC])
        else for (let r = 0; r < numRows; r++) points.push([startRow + r, absC])
      }
      break
    case 's-lr-mirror':
      for (let r = numRows - 1; r >= 0; r--) {
        const absR = startRow + r
        if ((numRows - 1 - r) % 2 === 0) for (let c = 0; c < numCols; c++) points.push([absR, startCol + c])
        else for (let c = numCols - 1; c >= 0; c--) points.push([absR, startCol + c])
      }
      break
    case 's-rl-mirror':
      for (let r = numRows - 1; r >= 0; r--) {
        const absR = startRow + r
        if ((numRows - 1 - r) % 2 === 0) for (let c = numCols - 1; c >= 0; c--) points.push([absR, startCol + c])
        else for (let c = 0; c < numCols; c++) points.push([absR, startCol + c])
      }
      break
    case 's-td-mirror':
      for (let c = numCols - 1; c >= 0; c--) {
        const absC = startCol + c
        if ((numCols - 1 - c) % 2 === 0) for (let r = 0; r < numRows; r++) points.push([startRow + r, absC])
        else for (let r = numRows - 1; r >= 0; r--) points.push([startRow + r, absC])
      }
      break
    case 's-dt-mirror':
      for (let c = numCols - 1; c >= 0; c--) {
        const absC = startCol + c
        if ((numCols - 1 - c) % 2 === 0) for (let r = numRows - 1; r >= 0; r--) points.push([startRow + r, absC])
        else for (let r = 0; r < numRows; r++) points.push([startRow + r, absC])
      }
      break
  }

  const disabledSet = new Set(disabledPanels)
  if (!useSmartPortSplit && !maxPixelsPerPort) {
    let firstLineDrawn = false
    const added: DrawnLine[] = []
    for (let i = 0; i < points.length - 1; i++) {
      const [r1, c1] = points[i]
      const [r2, c2] = points[i + 1]
      if (disabledSet.has(`${c1},${r1}`) || disabledSet.has(`${c2},${r2}`)) continue
      const line: DrawnLine = {
        x1: c1 * panelPxWidth + panelPxWidth / 2,
        y1: r1 * panelPxHeight + panelPxHeight / 2,
        x2: c2 * panelPxWidth + panelPxWidth / 2,
        y2: r2 * panelPxHeight + panelPxHeight / 2,
        color,
        width,
        arrowStart: false,
        arrowEnd: true,
      }
      if (!firstLineDrawn) {
        line.startNumber = effectiveCounter
        firstLineDrawn = true
      }
      added.push(line)
    }

    return {
      nextLines: [...linesToKeep, ...added],
      nextCounter: firstLineDrawn ? effectiveCounter + 1 : effectiveCounter,
      chainsSummary: firstLineDrawn
        ? [{ portNumber: effectiveCounter, panelCount: points.length, pixels: points.length * panelPxWidth * panelPxHeight, color }]
        : [],
    }
  }

  type PhysicalTilePoint = {
    key: string
    centerX: number
    centerY: number
    pixels: number
  }

  const includedSet = includedPanelKeys ? new Set(includedPanelKeys) : null
  const seenTiles = new Set<string>()
  const activeTiles: PhysicalTilePoint[] = []
  for (const [r, c] of points) {
    const tile = resolveTileAt(c, r, mergedPanels)
    const key = `${tile.col},${tile.row}`
    if (seenTiles.has(key)) continue
    seenTiles.add(key)
    if (disabledSet.has(key)) continue
    if (includedSet && !includedSet.has(key) && !tile.coveredKeys.some((coveredKey) => includedSet.has(coveredKey))) continue
    activeTiles.push({
      key,
      centerX: (tile.col + tile.colSpan / 2) * panelPxWidth,
      centerY: (tile.row + tile.rowSpan / 2) * panelPxHeight,
      pixels: tile.colSpan * tile.rowSpan * panelPxWidth * panelPxHeight,
    })
  }

  if (activeTiles.length === 0) {
    return { nextLines: linesToKeep, nextCounter: effectiveCounter, chainsSummary: [] }
  }

  const portPxCap = maxPixelsPerPort && maxPixelsPerPort > 0 ? maxPixelsPerPort : Number.POSITIVE_INFINITY
  const chains: PhysicalTilePoint[][] = []
  if (fixedPortNumber !== undefined) {
    // Route exclusively onto fixedPortNumber without exceeding its pixel capacity
    const singlePortChain: PhysicalTilePoint[] = []
    let portPx = 0
    for (const tile of activeTiles) {
      if (singlePortChain.length > 0 && portPx + tile.pixels > portPxCap) break
      singlePortChain.push(tile)
      portPx += tile.pixels
    }
    if (singlePortChain.length > 0) chains.push(singlePortChain)
  } else {
    const panelCountCap = !balancePorts && maxPanelsPerChain && maxPanelsPerChain > 0
      ? maxPanelsPerChain
      : Number.POSITIVE_INFINITY
    const totalSelPx = activeTiles.reduce((sum, tile) => sum + tile.pixels, 0)
    const minPortsNeeded = Number.isFinite(portPxCap) ? Math.max(1, Math.ceil(totalSelPx / portPxCap)) : 1

    let idx = 0
    while (idx < activeTiles.length) {
      const chainIdx = chains.length
      const remainingTiles = activeTiles.length - idx
      const remainingPorts = Math.max(1, minPortsNeeded - chainIdx)
      const targetCount = balancePorts ? Math.ceil(remainingTiles / remainingPorts) : panelCountCap

      const chain: PhysicalTilePoint[] = []
      let chainPixels = 0
      while (idx < activeTiles.length) {
        const tile = activeTiles[idx]
        const hitsCountCap = chain.length >= targetCount
        const hitsPixelCap = chain.length > 0 && chainPixels + tile.pixels > portPxCap
        if (hitsCountCap || hitsPixelCap) break
        chain.push(tile)
        chainPixels += tile.pixels
        idx += 1
      }
      if (chain.length === 0 && idx < activeTiles.length) {
        chain.push(activeTiles[idx])
        idx += 1
      }
      chains.push(chain)
    }
  }

  const added: DrawnLine[] = []
  const chainsSummary: SmartChainSummary[] = []
  let nextNum = fixedPortNumber !== undefined ? lineCounter : effectiveCounter

  for (const chain of chains) {
    const portNumber = fixedPortNumber !== undefined ? fixedPortNumber : nextNum
    if (fixedPortNumber === undefined) nextNum += 1
    const chainColor = getPortColor(portNumber, fixedProcessorIndex)
    const chainPx = chain.reduce((sum, tile) => sum + tile.pixels, 0)
    chainsSummary.push({
      portNumber,
      processorIndex: fixedProcessorIndex,
      panelCount: chain.length,
      pixels: chainPx,
      color: chainColor,
    })

    if (chain.length === 1) {
      added.push({
        x1: chain[0].centerX,
        y1: chain[0].centerY,
        x2: chain[0].centerX,
        y2: chain[0].centerY,
        color: chainColor,
        width,
        arrowStart: false,
        arrowEnd: false,
        startNumber: portNumber,
        portNumber,
        processorIndex: fixedProcessorIndex,
        panelKeys: [chain[0].key],
        ...(badgeLabel ? { badgeLabel } : {}),
      })
      continue
    }

    for (let i = 0; i < chain.length - 1; i += 1) {
      const from = chain[i]
      const to = chain[i + 1]
      const isJump = fixedPortNumber !== undefined && Math.hypot(to.centerX - from.centerX, to.centerY - from.centerY) > Math.max(panelPxWidth, panelPxHeight) * 2.1
      added.push({
        x1: from.centerX,
        y1: from.centerY,
        x2: to.centerX,
        y2: to.centerY,
        color: chainColor,
        width,
        arrowStart: false,
        arrowEnd: true,
        portNumber,
        processorIndex: fixedProcessorIndex,
        panelKeys: [from.key, to.key],
        ...(isJump ? { isContinuityLink: true } : {}),
        ...(i === 0 ? { startNumber: portNumber, ...(badgeLabel ? { badgeLabel } : {}) } : {}),
      })
    }
  }

  return {
    nextLines: [...linesToKeep, ...added],
    nextCounter: nextNum,
    chainsSummary,
  }
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + w - radius, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius)
  ctx.lineTo(x + w, y + h - radius)
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  ctx.lineTo(x + radius, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
  ctx.lineTo(x, y + radius)
  ctx.quadraticCurveTo(x, y, x + radius, y)
  ctx.closePath()
  ctx.fill()
}

function drawArrowHead(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, size: number, color: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(-size, -size / 2)
  ctx.lineTo(-size, size / 2)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
  ctx.restore()
}

export function renderPixelMapBaseCanvas(
  ctx: CanvasRenderingContext2D,
  model: PixelMapCanvasModel,
  appearance: PixelMapAppearance,
  specLines: string[],
): void {
  const totalW = model.widthPixels
  const totalH = model.heightPixels
  const panelW = model.panelWidthPixels
  const panelH = model.panelHeightPixels
  ctx.clearRect(0, 0, totalW, totalH)

  const autoContrast = appearance.autoContrast !== false
  const effectiveColor2 = appearance.isColor2Brighter ? deriveCompanionTileColor(appearance.color1) : appearance.color2
  const mergedPair = deriveMergedTilePair(appearance.color1, effectiveColor2)
  const mergedParityMap = assignMergedTileParities(model.panels)
  const panelColors = new Map<string, string>()

  for (const panel of model.panels) {
    if (!panel.enabled) continue
    const x = panel.column * panelW
    const y = panel.row * panelH
    const baseColor = (panel.row + panel.column) % 2 === 0 ? appearance.color1 : effectiveColor2
    const isMerged = panel.colSpan > 1 || panel.rowSpan > 1
    const fillColor = isMerged ? mergedPair[mergedParityMap.get(panel.key) ?? 0] : baseColor
    panelColors.set(panel.key, fillColor)
    ctx.fillStyle = fillColor
    ctx.fillRect(x, y, panelW * panel.colSpan, panelH * panel.rowSpan)
  }

  if (appearance.outlineEnabled && appearance.outlineSize > 0) {
    ctx.lineWidth = appearance.outlineSize
    for (const panel of model.panels) {
      if (!panel.enabled) continue
      const tileColor = panelColors.get(panel.key) ?? appearance.color1
      ctx.strokeStyle = autoContrast ? resolveReadableInk(tileColor, appearance.outlineColor, 2.0) : appearance.outlineColor
      ctx.strokeRect(panel.column * panelW, panel.row * panelH, panelW * panel.colSpan, panelH * panel.rowSpan)
    }
  }

  if (appearance.rasterEnabled && appearance.rasterSize > 0) {
    ctx.fillStyle = appearance.rasterColor
    const dotSize = Math.max(1, appearance.rasterSize)
    const step = dotSize * 2
    for (const panel of model.panels) {
      if (!panel.enabled) continue
      const baseX = panel.column * panelW
      const baseY = panel.row * panelH
      const spanW = panelW * panel.colSpan
      const spanH = panelH * panel.rowSpan
      for (let i = 0; i < spanW; i += step) {
        for (let j = 0; j < spanH; j += step) {
          ctx.fillRect(baseX + i, baseY + j, dotSize, dotSize)
        }
      }
    }
  }

  const avgWallLum = (relativeLuminance(appearance.color1) + relativeLuminance(effectiveColor2)) / 2
  const guideBackdropHex = avgWallLum > 0.56 ? '#f8fafc' : avgWallLum < 0.12 ? '#0f172a' : appearance.color1

  if (appearance.circleEffectEnabled) {
    const radius = Math.max(1, appearance.circleEffectSize || Math.min(totalW, totalH) * 0.25)
    const circleHex = autoContrast ? resolveReadableInk(guideBackdropHex, appearance.circleEffectColor, 2.4) : appearance.circleEffectColor
    ctx.strokeStyle = autoContrast ? hexToRgba(circleHex, 80) : circleHex
    ctx.lineWidth = Math.max(1, appearance.circleEffectThickness)
    ctx.beginPath()
    ctx.arc(totalW / 2, totalH / 2, radius, 0, 2 * Math.PI)
    ctx.stroke()
  }

  if (appearance.crossLineEffectEnabled) {
    const crossHex = autoContrast ? resolveReadableInk(guideBackdropHex, appearance.crossLineColor, 2.4) : appearance.crossLineColor
    ctx.strokeStyle = autoContrast ? hexToRgba(crossHex, 75) : crossHex
    ctx.lineWidth = Math.max(1, appearance.crossLineSize)
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(totalW, totalH)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(totalW, 0)
    ctx.lineTo(0, totalH)
    ctx.stroke()
  }

  if (appearance.numberingEnabled) {
    const fontSize = Math.max(8, appearance.numberingSize)
    ctx.font = `${fontSize}px "Segoe UI", Arial, sans-serif`
    const margin = 5
    for (const panel of model.panels) {
      if (!panel.enabled) continue
      const tileColor = panelColors.get(panel.key) ?? appearance.color1
      ctx.fillStyle = autoContrast ? resolveReadableInk(tileColor, appearance.numberingColor, 3.2) : appearance.numberingColor
      const label = formatPanelNumber(panel.row, panel.column, panel.sequence, appearance.numberingFormat)
      const spanW = panelW * panel.colSpan
      const spanH = panelH * panel.rowSpan
      let x = panel.column * panelW + spanW / 2
      let y = panel.row * panelH + spanH / 2
      if (appearance.numberingPosition === 'top-left') {
        ctx.textAlign = 'left'
        ctx.textBaseline = 'top'
        x = panel.column * panelW + margin
        y = panel.row * panelH + margin
      } else if (appearance.numberingPosition === 'top-right') {
        ctx.textAlign = 'right'
        ctx.textBaseline = 'top'
        x = panel.column * panelW + spanW - margin
        y = panel.row * panelH + margin
      } else {
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
      }
      ctx.fillText(label, x, y)
    }
  }

  if (appearance.customTextEnabled && appearance.customText.trim() !== '') {
    const textSize = Math.max(8, appearance.customTextSize)
    const cx = appearance.customTextX ?? totalW / 2
    const cy = appearance.customTextY ?? totalH / 2
    ctx.font = `bold ${textSize}px "Segoe UI", Arial, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    if (appearance.customTextBgEnabled) {
      const metrics = ctx.measureText(appearance.customText)
      const textHeight = textSize * 1.2
      const padding = 6
      ctx.fillStyle = hexToRgba(appearance.customTextBgColor, appearance.customTextBgOpacity)
      drawRoundedRect(ctx, cx - metrics.width / 2 - padding, cy - textHeight / 2 - padding, metrics.width + padding * 2, textHeight + padding * 2, 10)
    }
    ctx.fillStyle = appearance.customTextColor
    ctx.fillText(appearance.customText, cx, cy)
  }

  if (appearance.grayscaleEnabled) {
    const imageData = ctx.getImageData(0, 0, totalW, totalH)
    const data = imageData.data
    for (let i = 0; i < data.length; i += 4) {
      const avg = (data[i] + data[i + 1] + data[i + 2]) / 3
      data[i] = data[i + 1] = data[i + 2] = avg
    }
    ctx.putImageData(imageData, 0, 0)
  }

  if (appearance.invertColorsEnabled) {
    ctx.save()
    ctx.globalCompositeOperation = 'difference'
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, totalW, totalH)
    ctx.restore()
  }

  if (appearance.specificationEnabled && specLines.length > 0) {
    const specSize = Math.max(8, appearance.specificationSize)
    const specX = appearance.specificationX
    const specY = appearance.specificationY ?? Math.max(specSize * 1.5, totalH - 10)
    ctx.font = `${specSize}px "Segoe UI", Arial, sans-serif`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'bottom'
    if (appearance.specificationBgEnabled) {
      let maxWidth = 0
      for (const line of specLines) {
        const w = ctx.measureText(line).width
        if (w > maxWidth) maxWidth = w
      }
      const padding = 4
      const totalTextHeight = specLines.length * specSize * 1.2
      ctx.fillStyle = appearance.specificationBgColor
      ctx.fillRect(specX - padding, specY - totalTextHeight - padding + specSize * 0.2, maxWidth + padding * 2, totalTextHeight + padding * 2 - specSize * 0.2)
    }
    let yPos = specY
    ctx.fillStyle = appearance.specificationColor
    for (let i = specLines.length - 1; i >= 0; i--) {
      ctx.fillText(specLines[i], specX, yPos)
      yPos -= specSize * 1.2
    }
  }
}

export function expandSelectionGridKeys(selection: SelectionGrid): string[] {
  const keys: string[] = []
  for (let row = selection.startRow; row <= selection.endRow; row++) {
    for (let col = selection.startCol; col <= selection.endCol; col++) {
      keys.push(`${col},${row}`)
    }
  }
  return keys
}

export function renderPixelMapOverlayCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  lines: DrawnLine[],
  previewLine: DrawnLine | DrawnLine[] | null,
  selection: SelectionGrid | null,
  panelW: number,
  panelH: number,
  hovered: { row: number; col: number } | null,
  selectedPanels: string[] = [],
  mergedPanels: MergedPanelSpan[] = [],
  activeCursor: { col: number; row: number; color?: string } | null = null,
): void {
  ctx.clearRect(0, 0, width, height)
  const previewList = previewLine ? (Array.isArray(previewLine) ? previewLine : [previewLine]) : []
  const allLines = [...lines, ...previewList]
  for (const line of allLines) {
    const hasLength = line.x1 !== line.x2 || line.y1 !== line.y2
    if (hasLength) {
      const dx = line.x2 - line.x1
      const dy = line.y2 - line.y1
      const dist = Math.hypot(dx, dy)
      const useArc = Boolean(line.isContinuityLink && dist > Math.hypot(panelW, panelH) * 1.15)
      let ctrlX = (line.x1 + line.x2) / 2
      let ctrlY = (line.y1 + line.y2) / 2
      if (useArc && dist > 0) {
        const nx = -dy / dist
        const ny = dx / dist
        const bow = Math.min(Math.max(18, Math.min(panelW, panelH) * 0.42), dist * 0.22)
        const candUpY = ctrlY + (ny < 0 ? ny : -ny) * bow
        const preferDown = candUpY < 8
        const dirY = ny === 0 ? 1 : ny > 0 ? (preferDown ? 1 : -1) : (preferDown ? -1 : 1)
        ctrlX += nx * dirY * bow
        ctrlY += ny * dirY * bow
        ctrlX = Math.max(8, Math.min(width - 8, ctrlX))
        ctrlY = Math.max(8, Math.min(height - 8, ctrlY))
      }

      ctx.save()
      if (line.alpha !== undefined) ctx.globalAlpha = line.alpha
      ctx.strokeStyle = line.color
      ctx.lineWidth = line.width
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      if (line.dashed || useArc) {
        ctx.setLineDash([Math.max(7, line.width * 1.8), Math.max(5, line.width * 1.2)])
      }
      ctx.beginPath()
      ctx.moveTo(line.x1, line.y1)
      if (useArc) ctx.quadraticCurveTo(ctrlX, ctrlY, line.x2, line.y2)
      else ctx.lineTo(line.x2, line.y2)
      ctx.stroke()

      const arrowSize = line.width * 3
      const startAngle = useArc ? Math.atan2(ctrlY - line.y1, ctrlX - line.x1) : Math.atan2(dy, dx)
      const endAngle = useArc ? Math.atan2(line.y2 - ctrlY, line.x2 - ctrlX) : Math.atan2(dy, dx)
      if (line.arrowStart) drawArrowHead(ctx, line.x1, line.y1, startAngle + Math.PI, arrowSize, line.color)
      if (line.arrowEnd) drawArrowHead(ctx, line.x2, line.y2, endAngle, arrowSize, line.color)
      if (useArc) {
        ctx.fillStyle = line.color
        ctx.beginPath()
        ctx.arc(line.x2, line.y2, Math.max(3.5, line.width * 0.9), 0, 2 * Math.PI)
        ctx.fill()
      }
      ctx.restore()
    }
    if (line.startNumber !== undefined || line.badgeLabel) {
      const label = line.badgeLabel ?? String(line.startNumber)
      if (label.length <= 2) {
        const radius = Math.max(10, line.width * 2.5)
        ctx.fillStyle = line.color
        ctx.beginPath()
        ctx.arc(line.x1, line.y1, radius, 0, 2 * Math.PI)
        ctx.fill()
        ctx.fillStyle = '#ffffff'
        ctx.font = `bold ${Math.round(radius * 1.1)}px "Segoe UI", sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(label, line.x1, line.y1)
      } else {
        const fontSize = Math.max(11, Math.round(line.width * 2.3))
        ctx.font = `bold ${fontSize}px "Segoe UI", sans-serif`
        const tw = ctx.measureText(label).width
        const bw = tw + 12
        const bh = fontSize + 8
        ctx.fillStyle = line.color
        drawRoundedRect(ctx, line.x1 - bw / 2, line.y1 - bh / 2, bw, bh, 6)
        ctx.fillStyle = '#ffffff'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(label, line.x1, line.y1)
      }
    }
  }

  for (const key of selectedPanels) {
    const [colStr, rowStr] = key.split(',')
    const col = Number(colStr)
    const row = Number(rowStr)
    if (!Number.isFinite(col) || !Number.isFinite(row)) continue
    const tile = resolveTileAt(col, row, mergedPanels)
    const x = tile.col * panelW
    const y = tile.row * panelH
    const w = tile.colSpan * panelW
    const h = tile.rowSpan * panelH
    ctx.fillStyle = 'rgba(112, 217, 208, 0.24)'
    ctx.strokeStyle = 'rgba(112, 217, 208, 0.95)'
    ctx.lineWidth = 2
    ctx.fillRect(x, y, w, h)
    ctx.strokeRect(x + 1, y + 1, Math.max(1, w - 2), Math.max(1, h - 2))
  }

  if (selection) {
    const x = selection.startCol * panelW
    const y = selection.startRow * panelH
    const w = (selection.endCol - selection.startCol + 1) * panelW
    const h = (selection.endRow - selection.startRow + 1) * panelH
    ctx.fillStyle = 'rgba(112, 217, 208, 0.18)'
    ctx.strokeStyle = 'rgba(112, 217, 208, 0.95)'
    ctx.lineWidth = 2
    ctx.fillRect(x, y, w, h)
    ctx.strokeRect(x, y, w, h)
  }

  if (hovered) {
    const tile = resolveTileAt(hovered.col, hovered.row, mergedPanels)
    const x = tile.col * panelW
    const y = tile.row * panelH
    const w = tile.colSpan * panelW
    const h = tile.rowSpan * panelH
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'
    ctx.lineWidth = 2
    ctx.strokeRect(x + 1, y + 1, Math.max(1, w - 2), Math.max(1, h - 2))
  }

  if (activeCursor) {
    const tile = resolveTileAt(activeCursor.col, activeCursor.row, mergedPanels)
    const x = tile.col * panelW
    const y = tile.row * panelH
    const w = tile.colSpan * panelW
    const h = tile.rowSpan * panelH
    const accent = activeCursor.color || '#70d9d0'
    ctx.save()
    ctx.strokeStyle = accent
    ctx.lineWidth = Math.max(3, Math.round(Math.min(w, h) * 0.04))
    ctx.strokeRect(x + 3, y + 3, Math.max(2, w - 6), Math.max(2, h - 6))
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.arc(x + w / 2, y + h / 2, Math.max(5, Math.min(w, h) * 0.08), 0, 2 * Math.PI)
    ctx.fill()
    ctx.restore()
  }
}

export function renderOutlineOnlyCanvas(ctx: CanvasRenderingContext2D, model: PixelMapCanvasModel, color: string, lineWidth: number): void {
  ctx.clearRect(0, 0, model.widthPixels, model.heightPixels)
  ctx.strokeStyle = color || '#000000'
  ctx.lineWidth = Math.max(1, lineWidth)
  for (const panel of model.panels) {
    if (!panel.enabled) continue
    ctx.strokeRect(panel.column * model.panelWidthPixels, panel.row * model.panelHeightPixels, model.panelWidthPixels * panel.colSpan, model.panelHeightPixels * panel.rowSpan)
  }
}
