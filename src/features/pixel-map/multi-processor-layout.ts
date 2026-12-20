import type { MergedPanelSpan } from '../../domain/project/project-commands'
import { computeEffectiveProcessorSpecs, type ColorBitDepth, type LedProcessorProfile } from '../../domain/led/processor-profiles'
import {
  TOPOLOGY_PORT_COLORS,
  type DrawnLine,
  type SelectionGrid,
  type SmartChainSummary,
  type TopologyPresetId,
} from './pixel-map-appearance'
import { resolveTileAt } from './tile-layout'

export type ProcessorRigUnit = {
  id: string
  name: string
  model: string
  maximumPixels: number
  maximumPixelsPerPort: number
  outputPorts: number
  sparePorts: number
  refreshRateHz: number
  bitDepth: ColorBitDepth
}

export type ResolvedRigUnit = ProcessorRigUnit & {
  index: number
  activePorts: number
  effectiveMaximumPixels: number
  effectivePixelsPerPort: number
}

export type MultiDisplaySource = {
  key: string
  label: string
  columns: number
  rows: number
  cabPxW: number
  cabPxH: number
  cabWidthM: number
  cabHeightM: number
  disabledPanels: string[]
  mergedPanels: MergedPanelSpan[]
}

export type DisplayRegionInfo = {
  label: string
  startCol: number
  endCol: number
  rows: number
  activePanels: number
  pixels: number
}

export function resolveRigUnits(units: ProcessorRigUnit[]): ResolvedRigUnit[] {
  return units.map((unit, idx) => {
    const activePorts = Math.max(1, unit.outputPorts - unit.sparePorts)
    const specs = computeEffectiveProcessorSpecs({
      baseMaximumPixels: unit.maximumPixels,
      basePixelsPerPort: unit.maximumPixelsPerPort,
      outputPorts: activePorts,
      refreshRateHz: unit.refreshRateHz,
      bitDepth: unit.bitDepth,
    })
    return {
      ...unit,
      index: idx + 1,
      activePorts,
      effectiveMaximumPixels: specs.effectiveMaximumPixels,
      effectivePixelsPerPort: specs.effectivePixelsPerPort,
    }
  })
}

export function buildProcessorUnitFromProfile(
  index: number,
  profile: Pick<LedProcessorProfile, 'model' | 'maximumPixels' | 'maximumPixelsPerPort' | 'outputPorts' | 'sparePortsRecommended'>,
  refreshRateHz = 60,
  bitDepth: ColorBitDepth = 8,
): ProcessorRigUnit {
  return {
    id: `proc-${index}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: `Processor ${index}`,
    model: profile.model,
    maximumPixels: profile.maximumPixels,
    maximumPixelsPerPort: profile.maximumPixelsPerPort,
    outputPorts: profile.outputPorts,
    sparePorts: profile.sparePortsRecommended,
    refreshRateHz,
    bitDepth,
  }
}

/** Combine multiple separate LED displays side-by-side into one shared processor canvas with isolated spacer columns. */
export function buildCompositeMultiDisplayGrid(sources: MultiDisplaySource[]): {
  label: string
  columns: number
  rows: number
  cabPxW: number
  cabPxH: number
  cabWidthM: number
  cabHeightM: number
  widthM: number
  heightM: number
  disabledPanels: string[]
  mergedPanels: MergedPanelSpan[]
  regions: DisplayRegionInfo[]
  mixedResolutionWarning?: string
} {
  if (sources.length === 0) {
    return {
      label: 'Empty',
      columns: 1,
      rows: 1,
      cabPxW: 128,
      cabPxH: 128,
      cabWidthM: 0.5,
      cabHeightM: 0.5,
      widthM: 0.5,
      heightM: 0.5,
      disabledPanels: ['0,0'],
      mergedPanels: [],
      regions: [],
    }
  }
  const base = sources[0]
  if (sources.length === 1) {
    const disabledSet = new Set(base.disabledPanels)
    let activePanels = 0
    for (let r = 0; r < base.rows; r += 1) {
      for (let c = 0; c < base.columns; c += 1) {
        if (!disabledSet.has(`${c},${r}`)) activePanels += 1
      }
    }
    return {
      ...base,
      widthM: base.columns * base.cabWidthM,
      heightM: base.rows * base.cabHeightM,
      regions: [{
        label: base.label,
        startCol: 0,
        endCol: base.columns - 1,
        rows: base.rows,
        activePanels,
        pixels: activePanels * base.cabPxW * base.cabPxH,
      }],
    }
  }

  const maxRows = Math.max(...sources.map((src) => src.rows))
  const disabled: string[] = []
  const merged: MergedPanelSpan[] = []
  const regions: DisplayRegionInfo[] = []
  let colCursor = 0
  let hasMixedCabinet = false

  sources.forEach((src, srcIdx) => {
    if (src.cabPxW !== base.cabPxW || src.cabPxH !== base.cabPxH) {
      hasMixedCabinet = true
    }
    const startCol = colCursor
    const srcDisabled = new Set(src.disabledPanels)
    for (const key of srcDisabled) {
      const [c, r] = key.split(',').map(Number)
      if (Number.isFinite(c) && Number.isFinite(r)) {
        disabled.push(`${startCol + c},${r}`)
      }
    }
    // Disable unused rows below shorter displays so cabling skips blank space
    for (let r = src.rows; r < maxRows; r += 1) {
      for (let c = 0; c < src.columns; c += 1) {
        disabled.push(`${startCol + c},${r}`)
      }
    }
    for (const m of src.mergedPanels) {
      merged.push({ ...m, col: startCol + m.col })
    }
    let activeCount = 0
    for (let r = 0; r < src.rows; r += 1) {
      for (let c = 0; c < src.columns; c += 1) {
        if (!srcDisabled.has(`${c},${r}`)) activeCount += 1
      }
    }
    regions.push({
      label: src.label,
      startCol,
      endCol: startCol + src.columns - 1,
      rows: src.rows,
      activePanels: activeCount,
      pixels: activeCount * src.cabPxW * src.cabPxH,
    })

    colCursor += src.columns
    if (srcIdx < sources.length - 1) {
      for (let r = 0; r < maxRows; r += 1) {
        disabled.push(`${colCursor},${r}`)
      }
      colCursor += 1
    }
  })

  const totalCols = Math.max(1, colCursor)
  return {
    label: sources.map((s) => s.label).join(' + '),
    columns: totalCols,
    rows: maxRows,
    cabPxW: base.cabPxW,
    cabPxH: base.cabPxH,
    cabWidthM: base.cabWidthM,
    cabHeightM: base.cabHeightM,
    widthM: totalCols * base.cabWidthM,
    heightM: maxRows * base.cabHeightM,
    disabledPanels: [...new Set(disabled)],
    mergedPanels: merged,
    regions,
    mixedResolutionWarning: hasMixedCabinet
      ? `Selected displays use different cabinet pixel sizes; shared canvas previews using ${base.label} (${base.cabPxW}×${base.cabPxH} px).`
      : undefined,
  }
}

export type ProcessorZoneSplitMode = 'left-right' | 'top-bottom' | 'sequential'

type TilePoint = {
  key: string
  centerX: number
  centerY: number
  pixels: number
}

type ZoneLine = {
  tiles: TilePoint[]
  totalPixels: number
}

type LineTraversal = {
  axis: 'row' | 'column'
  reverseLines: boolean
  reversePrimary: boolean
}

function getPresetLineTraversal(topologyId: TopologyPresetId): LineTraversal {
  switch (topologyId) {
    case 's-lr':
      return { axis: 'row', reverseLines: false, reversePrimary: false }
    case 's-rl':
      return { axis: 'row', reverseLines: false, reversePrimary: true }
    case 's-lr-mirror':
      return { axis: 'row', reverseLines: true, reversePrimary: false }
    case 's-rl-mirror':
      return { axis: 'row', reverseLines: true, reversePrimary: true }
    case 's-td':
      return { axis: 'column', reverseLines: false, reversePrimary: false }
    case 's-dt':
      return { axis: 'column', reverseLines: false, reversePrimary: true }
    case 's-td-mirror':
      return { axis: 'column', reverseLines: true, reversePrimary: false }
    case 's-dt-mirror':
      return { axis: 'column', reverseLines: true, reversePrimary: true }
  }
}

/** Partition a rectangular wall selection evenly into contiguous column or row zones across processors. */
export function partitionSelectionIntoZones(
  selection: SelectionGrid,
  processorCount: number,
  mode: Exclude<ProcessorZoneSplitMode, 'sequential'> = 'left-right',
): SelectionGrid[] {
  const count = Math.max(1, processorCount)
  if (count === 1) return [selection]

  if (mode === 'top-bottom') {
    const totalRows = Math.max(1, selection.endRow - selection.startRow + 1)
    return Array.from({ length: count }, (_, idx) => ({
      startCol: selection.startCol,
      endCol: selection.endCol,
      startRow: selection.startRow + Math.floor((totalRows * idx) / count),
      endRow: selection.startRow + Math.floor((totalRows * (idx + 1)) / count) - 1,
    }))
  }

  const totalCols = Math.max(1, selection.endCol - selection.startCol + 1)
  return Array.from({ length: count }, (_, idx) => ({
    startCol: selection.startCol + Math.floor((totalCols * idx) / count),
    endCol: selection.startCol + Math.floor((totalCols * (idx + 1)) / count) - 1,
    startRow: selection.startRow,
    endRow: selection.endRow,
  }))
}

function collectZoneLines(params: {
  zone: SelectionGrid
  topologyId: TopologyPresetId
  panelPxWidth: number
  panelPxHeight: number
  disabledSet: Set<string>
  mergedPanels: MergedPanelSpan[]
  usedKeys: Set<string>
}): ZoneLine[] {
  const { zone, topologyId, panelPxWidth, panelPxHeight, disabledSet, mergedPanels, usedKeys } = params
  if (zone.endCol < zone.startCol || zone.endRow < zone.startRow) return []
  const { axis, reverseLines, reversePrimary } = getPresetLineTraversal(topologyId)
  const lineStart = axis === 'row' ? zone.startRow : zone.startCol
  const lineEnd = axis === 'row' ? zone.endRow : zone.endCol
  const primaryStart = axis === 'row' ? zone.startCol : zone.startRow
  const primaryEnd = axis === 'row' ? zone.endCol : zone.endRow

  const lineCoords = Array.from({ length: lineEnd - lineStart + 1 }, (_, i) => lineStart + i)
  if (reverseLines) lineCoords.reverse()
  const primaryCoords = Array.from({ length: primaryEnd - primaryStart + 1 }, (_, i) => primaryStart + i)
  if (reversePrimary) primaryCoords.reverse()

  const lines: ZoneLine[] = []
  for (const lineCoord of lineCoords) {
    const tiles: TilePoint[] = []
    let totalPixels = 0
    for (const primaryCoord of primaryCoords) {
      const col = axis === 'row' ? primaryCoord : lineCoord
      const row = axis === 'row' ? lineCoord : primaryCoord
      const tile = resolveTileAt(col, row, mergedPanels)
      if (
        tile.col < zone.startCol ||
        tile.col > zone.endCol ||
        tile.row < zone.startRow ||
        tile.row > zone.endRow ||
        disabledSet.has(tile.key) ||
        usedKeys.has(tile.key)
      ) {
        continue
      }
      usedKeys.add(tile.key)
      const pixels = tile.colSpan * tile.rowSpan * panelPxWidth * panelPxHeight
      tiles.push({
        key: tile.key,
        centerX: (tile.col + tile.colSpan / 2) * panelPxWidth,
        centerY: (tile.row + tile.rowSpan / 2) * panelPxHeight,
        pixels,
      })
      totalPixels += pixels
    }
    if (tiles.length > 0) lines.push({ tiles, totalPixels })
  }
  return lines
}

function flattenSerpentine(lines: ZoneLine[]): TilePoint[] {
  const ordered: TilePoint[] = []
  lines.forEach((line, idx) => {
    const directed = idx % 2 === 1 ? [...line.tiles].reverse() : line.tiles
    ordered.push(...directed)
  })
  return ordered
}

function emitChainLines(params: {
  chain: TilePoint[]
  processor: ResolvedRigUnit
  port: number
  color: string
  lineWidth: number
  showProcessorBadge: boolean
  lines: DrawnLine[]
  chainsSummary: SmartChainSummary[]
}): void {
  const { chain, processor, port, color, lineWidth, showProcessorBadge, lines, chainsSummary } = params
  if (chain.length === 0) return
  const badgeLabel = showProcessorBadge ? `P${processor.index}·${port}` : undefined
  const pixels = chain.reduce((sum, tile) => sum + tile.pixels, 0)
  chainsSummary.push({
    portNumber: port,
    processorIndex: processor.index,
    processorName: processor.name,
    panelCount: chain.length,
    pixels,
    color,
  })

  if (chain.length === 1) {
    lines.push({
      x1: chain[0].centerX,
      y1: chain[0].centerY,
      x2: chain[0].centerX,
      y2: chain[0].centerY,
      color,
      width: lineWidth,
      arrowStart: false,
      arrowEnd: false,
      startNumber: port,
      portNumber: port,
      processorIndex: processor.index,
      ...(badgeLabel ? { badgeLabel } : {}),
    })
    return
  }

  for (let i = 0; i < chain.length - 1; i += 1) {
    const from = chain[i]
    const to = chain[i + 1]
    lines.push({
      x1: from.centerX,
      y1: from.centerY,
      x2: to.centerX,
      y2: to.centerY,
      color,
      width: lineWidth,
      arrowStart: false,
      arrowEnd: true,
      portNumber: port,
      processorIndex: processor.index,
      ...(i === 0 ? { startNumber: port, ...(badgeLabel ? { badgeLabel } : {}) } : {}),
    })
  }
}

function packTilesIntoPorts(
  tiles: TilePoint[],
  processor: ResolvedRigUnit,
  maxCountPerPort: number,
  balanceAcrossMinPorts: boolean,
): { chains: TilePoint[][]; unrouted: TilePoint[] } {
  if (tiles.length === 0) return { chains: [], unrouted: [] }
  const portCap = processor.effectivePixelsPerPort > 0 ? processor.effectivePixelsPerPort : Number.POSITIVE_INFINITY
  const procCap = processor.effectiveMaximumPixels > 0 ? processor.effectiveMaximumPixels : Number.POSITIVE_INFINITY

  // Trim to processor capacity first when balancing across minimum required ports
  const totalTilesPx = tiles.reduce((sum, tile) => sum + tile.pixels, 0)
  const effectiveTargetPx = Math.min(totalTilesPx, procCap)
  const minPortsNeeded = Number.isFinite(portCap) && balanceAcrossMinPorts
    ? Math.max(1, Math.min(processor.activePorts, Math.ceil(effectiveTargetPx / portCap)))
    : 1

  const chains: TilePoint[][] = []
  let idx = 0
  let procUsedPx = 0

  for (let portOffset = 0; portOffset < processor.activePorts && idx < tiles.length; portOffset += 1) {
    const remainingTiles = tiles.length - idx
    const remainingPorts = Math.max(1, minPortsNeeded - portOffset)
    const targetCount = balanceAcrossMinPorts
      ? Math.min(maxCountPerPort, Math.ceil(remainingTiles / remainingPorts))
      : maxCountPerPort

    const chain: TilePoint[] = []
    let portUsedPx = 0
    while (idx < tiles.length && chain.length < targetCount) {
      const next = tiles[idx]
      if (portUsedPx + next.pixels > portCap) break
      if (procUsedPx + next.pixels > procCap) break
      chain.push(next)
      portUsedPx += next.pixels
      procUsedPx += next.pixels
      idx += 1
    }
    if (chain.length === 0) break
    chains.push(chain)
  }

  return { chains, unrouted: tiles.slice(idx) }
}

function runWholeLineGroupingPass(
  lines: ZoneLine[],
  activePorts: number,
  portCap: number,
  balanced: boolean,
): { groups: ZoneLine[][]; consumedLines: number } {
  const groups: ZoneLine[][] = []
  let lineIdx = 0
  for (let portOffset = 0; portOffset < activePorts && lineIdx < lines.length; portOffset += 1) {
    const remainingLines = lines.length - lineIdx
    const remainingPorts = activePorts - portOffset
    const targetLines = balanced ? Math.ceil(remainingLines / remainingPorts) : remainingLines

    const group: ZoneLine[] = []
    let groupPx = 0
    while (lineIdx < lines.length && group.length < targetLines) {
      const next = lines[lineIdx]
      if (group.length > 0 && groupPx + next.totalPixels > portCap) break
      if (group.length === 0 && next.totalPixels > portCap) break
      group.push(next)
      groupPx += next.totalPixels
      lineIdx += 1
    }
    if (group.length === 0) break
    groups.push(group)
  }
  return { groups, consumedLines: lineIdx }
}

function groupWholeLinesAcrossPorts(
  lines: ZoneLine[],
  activePorts: number,
  portCap: number,
): { groups: ZoneLine[][]; consumedLines: number } {
  const balancedPass = runWholeLineGroupingPass(lines, activePorts, portCap, true)
  if (balancedPass.consumedLines === lines.length) return balancedPass

  const greedyPass = runWholeLineGroupingPass(lines, activePorts, portCap, false)
  return greedyPass.consumedLines > balancedPass.consumedLines ? greedyPass : balancedPass
}

function splitOversizedLine(
  tiles: TilePoint[],
  remainingPorts: number,
  portCap: number,
): { segments: TilePoint[][]; leftover: TilePoint[] } {
  if (remainingPorts <= 0) return { segments: [], leftover: tiles }
  const totalPx = tiles.reduce((sum, tile) => sum + tile.pixels, 0)
  const minPortsNeeded = Number.isFinite(portCap) ? Math.max(1, Math.ceil(totalPx / portCap)) : 1
  const balanceToPorts = minPortsNeeded <= remainingPorts ? minPortsNeeded : 0

  const segments: TilePoint[][] = []
  let idx = 0
  while (idx < tiles.length && segments.length < remainingPorts) {
    const segIdx = segments.length
    const targetCount = balanceToPorts > 0
      ? Math.ceil((tiles.length - idx) / Math.max(1, balanceToPorts - segIdx))
      : Number.POSITIVE_INFINITY

    const segment: TilePoint[] = []
    let segmentPx = 0
    while (idx < tiles.length && segment.length < targetCount) {
      const next = tiles[idx]
      if (segmentPx + next.pixels > portCap) break
      segment.push(next)
      segmentPx += next.pixels
      idx += 1
    }
    if (segment.length === 0) break
    segments.push(segment)
  }

  return { segments, leftover: tiles.slice(idx) }
}

function routeLinesForProcessor(zoneLines: ZoneLine[], processor: ResolvedRigUnit): {
  chains: TilePoint[][]
  unroutedTiles: TilePoint[]
} {
  if (zoneLines.length === 0) return { chains: [], unroutedTiles: [] }

  const portCap = processor.effectivePixelsPerPort > 0 ? processor.effectivePixelsPerPort : Number.POSITIVE_INFINITY
  const procCap = processor.effectiveMaximumPixels > 0 ? processor.effectiveMaximumPixels : Number.POSITIVE_INFINITY

  const routableLines: ZoneLine[] = []
  const unroutedTiles: TilePoint[] = []
  let usedProcPx = 0
  let hitProcCap = false

  for (const line of zoneLines) {
    if (hitProcCap) {
      unroutedTiles.push(...line.tiles)
      continue
    }
    if (usedProcPx + line.totalPixels <= procCap) {
      routableLines.push(line)
      usedProcPx += line.totalPixels
      continue
    }
    hitProcCap = true
    const partial: TilePoint[] = []
    let partialPx = 0
    for (let i = 0; i < line.tiles.length; i += 1) {
      const tile = line.tiles[i]
      if (usedProcPx + tile.pixels <= procCap) {
        partial.push(tile)
        partialPx += tile.pixels
        usedProcPx += tile.pixels
      } else {
        unroutedTiles.push(...line.tiles.slice(i))
        break
      }
    }
    if (partial.length > 0) {
      routableLines.push({ tiles: partial, totalPixels: partialPx })
    }
  }

  if (routableLines.length === 0) return { chains: [], unroutedTiles }

  const allLinesFitPort = routableLines.every((line) => line.totalPixels <= portCap)
  const activePorts = processor.activePorts

  // 1 straight row (or column) per port whenever lines <= active ports and each fits port capacity
  if (allLinesFitPort && routableLines.length <= activePorts) {
    return {
      chains: routableLines.map((line) => line.tiles),
      unroutedTiles,
    }
  }

  // Group whole lines cleanly across ports whenever lines > active ports
  if (allLinesFitPort) {
    const grouped = groupWholeLinesAcrossPorts(routableLines, activePorts, portCap)
    if (grouped.consumedLines === routableLines.length) {
      return {
        chains: grouped.groups.map((group) => flattenSerpentine(group)),
        unroutedTiles,
      }
    }
    const wholeGroupedChains = grouped.groups.map((group) => flattenSerpentine(group))
    const wholeRoutedCount = wholeGroupedChains.reduce((sum, chain) => sum + chain.length, 0)
    const serpentinePacked = packTilesIntoPorts(flattenSerpentine(routableLines), processor, Number.POSITIVE_INFINITY, true)
    const serpentineRoutedCount = serpentinePacked.chains.reduce((sum, chain) => sum + chain.length, 0)
    if (serpentineRoutedCount > wholeRoutedCount) {
      return {
        chains: serpentinePacked.chains,
        unroutedTiles: [...serpentinePacked.unrouted, ...unroutedTiles],
      }
    }
    const leftoverFromWhole = routableLines.slice(grouped.consumedLines).flatMap((line) => line.tiles)
    return {
      chains: wholeGroupedChains,
      unroutedTiles: [...leftoverFromWhole, ...unroutedTiles],
    }
  }

  // Split only oversized lines into contiguous port segments
  const chains: TilePoint[][] = []
  const leftoverTiles: TilePoint[] = []
  for (let lineIdx = 0; lineIdx < routableLines.length; lineIdx += 1) {
    const line = routableLines[lineIdx]
    const remainingPorts = activePorts - chains.length
    if (remainingPorts <= 0) {
      leftoverTiles.push(...routableLines.slice(lineIdx).flatMap((l) => l.tiles))
      break
    }
    if (line.totalPixels <= portCap) {
      chains.push(line.tiles)
      continue
    }
    const split = splitOversizedLine(line.tiles, remainingPorts, portCap)
    chains.push(...split.segments)
    if (split.leftover.length > 0) {
      leftoverTiles.push(...split.leftover)
      leftoverTiles.push(...routableLines.slice(lineIdx + 1).flatMap((l) => l.tiles))
      break
    }
  }

  if (leftoverTiles.length > 0 && routableLines.length > activePorts) {
    const segmentRoutedCount = chains.reduce((sum, chain) => sum + chain.length, 0)
    const serpentinePacked = packTilesIntoPorts(flattenSerpentine(routableLines), processor, Number.POSITIVE_INFINITY, true)
    const serpentineRoutedCount = serpentinePacked.chains.reduce((sum, chain) => sum + chain.length, 0)
    if (serpentineRoutedCount > segmentRoutedCount) {
      return {
        chains: serpentinePacked.chains,
        unroutedTiles: [...serpentinePacked.unrouted, ...unroutedTiles],
      }
    }
  }

  return {
    chains,
    unroutedTiles: [...leftoverTiles, ...unroutedTiles],
  }
}

/** Auto-split LED cabling across 1 or more processors using even rectangular zones (or sequential fallback) and clean line-per-port routing. */
export function routeAcrossProcessorRig(params: {
  topologyId: TopologyPresetId
  selection: SelectionGrid
  panelPxWidth: number
  panelPxHeight: number
  disabledPanels: string[]
  mergedPanels: MergedPanelSpan[]
  rig: ResolvedRigUnit[]
  balancePorts: boolean
  panelsPerChain: number
  lineColor: string
  lineWidth: number
  zoneSplitMode?: ProcessorZoneSplitMode
  straightLinePerPort?: boolean
}): {
  lines: DrawnLine[]
  chainsSummary: SmartChainSummary[]
  unroutedPanels: number
  unroutedPixels: number
} {
  const {
    topologyId,
    selection,
    panelPxWidth,
    panelPxHeight,
    disabledPanels,
    mergedPanels,
    rig,
    balancePorts,
    panelsPerChain,
    lineWidth,
    zoneSplitMode = 'left-right',
    straightLinePerPort = true,
  } = params

  const disabledSet = new Set(disabledPanels)
  const lines: DrawnLine[] = []
  const chainsSummary: SmartChainSummary[] = []
  const showProcessorBadge = rig.length > 1
  const unroutedTiles: TilePoint[] = []
  let globalColorIdx = 0

  if (rig.length === 0) {
    const allTiles = flattenSerpentine(
      collectZoneLines({
        zone: selection,
        topologyId,
        panelPxWidth,
        panelPxHeight,
        disabledSet,
        mergedPanels,
        usedKeys: new Set(),
      }),
    )
    return {
      lines,
      chainsSummary,
      unroutedPanels: allTiles.length,
      unroutedPixels: allTiles.reduce((sum, tile) => sum + tile.pixels, 0),
    }
  }

  if (zoneSplitMode === 'sequential') {
    const allLines = collectZoneLines({
      zone: selection,
      topologyId,
      panelPxWidth,
      panelPxHeight,
      disabledSet,
      mergedPanels,
      usedKeys: new Set(),
    })

    if (balancePorts && straightLinePerPort) {
      let lineCursor = 0
      for (let rigIdx = 0; rigIdx < rig.length && lineCursor < allLines.length; rigIdx += 1) {
        const unit = rig[rigIdx]
        const remainingLines = allLines.length - lineCursor
        const remainingRigPorts = rig.slice(rigIdx).reduce((sum, u) => sum + u.activePorts, 0)
        const procCap = unit.effectiveMaximumPixels > 0 ? unit.effectiveMaximumPixels : Number.POSITIVE_INFINITY
        const targetLineCount = remainingLines <= remainingRigPorts
          ? Math.min(unit.activePorts, remainingLines)
          : Math.ceil((remainingLines * unit.activePorts) / Math.max(1, remainingRigPorts))

        const unitLines: ZoneLine[] = []
        let unitPx = 0
        while (lineCursor < allLines.length && unitLines.length < targetLineCount) {
          const next = allLines[lineCursor]
          if (unitPx + next.totalPixels > procCap) break
          unitLines.push(next)
          unitPx += next.totalPixels
          lineCursor += 1
        }
        // If no full line fit but processor still has room for partial line, pass the next line to routeLinesForProcessor
        if (unitLines.length === 0 && lineCursor < allLines.length && rigIdx === rig.length - 1) {
          unitLines.push(allLines[lineCursor])
          lineCursor += 1
        }

        const routedUnit = routeLinesForProcessor(unitLines, unit)
        routedUnit.chains.forEach((chain, chainIdx) => {
          const color = TOPOLOGY_PORT_COLORS[globalColorIdx % TOPOLOGY_PORT_COLORS.length]
          globalColorIdx += 1
          emitChainLines({
            chain,
            processor: unit,
            port: chainIdx + 1,
            color,
            lineWidth,
            showProcessorBadge,
            lines,
            chainsSummary,
          })
        })
        unroutedTiles.push(...routedUnit.unroutedTiles)
      }
      if (lineCursor < allLines.length) {
        for (let i = lineCursor; i < allLines.length; i += 1) unroutedTiles.push(...allLines[i].tiles)
      }
    } else {
      let remainingTiles = flattenSerpentine(allLines)
      const maxCount = !balancePorts && panelsPerChain > 0 ? panelsPerChain : Number.POSITIVE_INFINITY
      for (const unit of rig) {
        if (remainingTiles.length === 0) break
        const packed = packTilesIntoPorts(remainingTiles, unit, maxCount, false)
        packed.chains.forEach((chain, chainIdx) => {
          const color = TOPOLOGY_PORT_COLORS[globalColorIdx % TOPOLOGY_PORT_COLORS.length]
          globalColorIdx += 1
          emitChainLines({
            chain,
            processor: unit,
            port: chainIdx + 1,
            color,
            lineWidth,
            showProcessorBadge,
            lines,
            chainsSummary,
          })
        })
        remainingTiles = packed.unrouted
      }
      unroutedTiles.push(...remainingTiles)
    }

    return {
      lines,
      chainsSummary,
      unroutedPanels: unroutedTiles.length,
      unroutedPixels: unroutedTiles.reduce((sum, tile) => sum + tile.pixels, 0),
    }
  }

  const zones = partitionSelectionIntoZones(selection, rig.length, zoneSplitMode)
  const usedKeys = new Set<string>()
  const maxCount = !balancePorts && panelsPerChain > 0 ? panelsPerChain : Number.POSITIVE_INFINITY

  rig.forEach((unit, idx) => {
    const zone = zones[idx]
    const zoneLines = collectZoneLines({
      zone,
      topologyId,
      panelPxWidth,
      panelPxHeight,
      disabledSet,
      mergedPanels,
      usedKeys,
    })
    if (zoneLines.length === 0) return

    const routedUnit = balancePorts && straightLinePerPort
      ? routeLinesForProcessor(zoneLines, unit)
      : (() => {
          const packed = packTilesIntoPorts(flattenSerpentine(zoneLines), unit, maxCount, balancePorts)
          return { chains: packed.chains, unroutedTiles: packed.unrouted }
        })()

    routedUnit.chains.forEach((chain, chainIdx) => {
      const color = TOPOLOGY_PORT_COLORS[globalColorIdx % TOPOLOGY_PORT_COLORS.length]
      globalColorIdx += 1
      emitChainLines({
        chain,
        processor: unit,
        port: chainIdx + 1,
        color,
        lineWidth,
        showProcessorBadge,
        lines,
        chainsSummary,
      })
    })
    unroutedTiles.push(...routedUnit.unroutedTiles)
  })

  return {
    lines,
    chainsSummary,
    unroutedPanels: unroutedTiles.length,
    unroutedPixels: unroutedTiles.reduce((sum, tile) => sum + tile.pixels, 0),
  }
}
