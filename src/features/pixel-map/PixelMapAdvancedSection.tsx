import { useMemo, useRef, useState } from 'react'
import { type PixelMapPattern } from '../../domain/layout/pixel-map'
import type { PixelMapEngineeringPlan, PortAssignmentResult } from '../../domain/layout/pixel-map-engineering'
import type { PixelMapCablePlan } from '../../domain/layout/cable-plan'
import type { ProjectPowerLoad } from '../../domain/led/project-power-load'
import type { ProjectSupportLoad } from '../../domain/led/project-support-load'
import type { ProcessorLoad } from '../../domain/led/processor-calculation'
import {
  BIT_DEPTH_OPTIONS,
  DEFAULT_PROCESSOR_ID,
  REFRESH_RATE_OPTIONS,
  findProcessorProfileByModel,
  getProcessorProfile,
  ledProcessorProfiles,
  type ColorBitDepth,
} from '../../domain/led/processor-profiles'
import type { CircuitPlan } from '../../domain/led/circuit-planning'
import type { ProfileReviewState } from '../../domain/led/profile-types'
import type { MergedPanelSpan, PixelMapSettings, ProjectScreen } from '../../domain/project/project-commands'
import {
  buildCompositeMultiDisplayGrid,
  buildProcessorUnitFromProfile,
  resolveRigUnits,
  routeAcrossProcessorRig,
  type DisplayRegionInfo,
  type MultiDisplaySource,
  type ProcessorRigUnit,
  type ProcessorZoneSplitMode,
  type ResolvedRigUnit,
} from './multi-processor-layout'
import { PixelMapCanvas } from './PixelMapCanvas'
import { PixelMapTopologyTools, type DrawingToolSettings, type TopologyRoutingMode } from './PixelMapTopologyTools'
import { SentScreensGallery } from './SentScreensGallery'
import {
  buildSpecificationLines,
  buildTopologyLines,
  calculateTileSelectionCapacity,
  createDefaultAppearance,
  fitSelectionToPortLimit,
  getPortColor,
  getTileCenterCoords,
  traceSegmentPanelKeys,
  type DrawnLine,
  type LengthUnit,
  type PixelMapAppearance,
  type SelectionGrid,
  type SmartChainSummary,
  type TopologyPresetId,
} from './pixel-map-appearance'
import { summarizePanelCounts } from './tile-layout'
import type { SentPixelMapPayload } from './sent-screens-store'
import { formatPowerBasisLabel, type WiringEngineeringSnapshot } from '../../domain/documents/wiring-engineering-types'

type ProcessorPlanState = {
  maximumPixels: number
  maximumPixelsPerPort: number
  outputPorts: number
  sparePorts: number
  model: string
  confidence: ProfileReviewState
  maxWidthPx?: number
  maxHeightPx?: number
  minWidthPx?: number
  minHeightPx?: number
}

type ActiveReferenceSpec = {
  screen: ProjectScreen
  unit: LengthUnit
  appearance: PixelMapAppearance
  customTextSynced: boolean
  specLines: string[]
  canvasInfoText: string
  exportName: string
  disabledPanels: string[]
  mergedPanels: MergedPanelSpan[]
  totalPanels: number
}

type PixelMapAdvancedSectionProps = {
  activeRef: ActiveReferenceSpec
  sentPixelMaps: SentPixelMapPayload[]
  advancedScreens: SentPixelMapPayload[]
  onAdvancedScreensChange: (items: SentPixelMapPayload[]) => void
  pixelSettings: PixelMapSettings
  onUpdateSettings: (next: Partial<PixelMapSettings>) => void
  processorPlan: ProcessorPlanState
  effectiveProcessorSpecs: { effectiveMaximumPixels: number; effectivePixelsPerPort: number; rateFactor: number }
  onUpdateProcessor: (next: Partial<ProcessorPlanState>) => void
  onSelectProcessorPreset: (id: string) => void
  engineering: PixelMapEngineeringPlan
  portAssignment: PortAssignmentResult
  cablePlan: PixelMapCablePlan
  powerLoad: ProjectPowerLoad
  supportLoad: ProjectSupportLoad
  processorLoad: ProcessorLoad
  circuitPlan?: CircuitPlan
}

/** Ordered Advanced options workspace with isolated wiring diagram copy and saved wiring list. */
export function PixelMapAdvancedSection({
  activeRef,
  sentPixelMaps,
  advancedScreens,
  onAdvancedScreensChange,
  pixelSettings,
  onUpdateSettings,
  processorPlan,
  onUpdateProcessor,
  onSelectProcessorPreset,
  engineering,
  portAssignment,
  cablePlan,
  powerLoad,
  supportLoad,
  processorLoad,
  circuitPlan,
}: PixelMapAdvancedSectionProps) {
  const [mappingScope, setMappingScope] = useState<'single-screen' | 'multi-display'>('single-screen')
  const [selectedDisplayKeys, setSelectedDisplayKeys] = useState<string[]>(['active'])
  const [referenceChoice, setReferenceChoice] = useState<string>('active')
  const [loadedWiringRef, setLoadedWiringRef] = useState<SentPixelMapPayload | undefined>()
  const [activeWiringId, setActiveWiringId] = useState<string | undefined>()
  const [advDrawing, setAdvDrawing] = useState<DrawingToolSettings>({
    drawMode: true,
    color: '#ff0000',
    width: 5,
    arrowStart: false,
    arrowEnd: true,
    autoPortColor: true,
  })
  const [advDrawnLines, setAdvDrawnLines] = useState<DrawnLine[]>([])
  const advDrawnLinesRef = useRef<DrawnLine[]>([])
  const [previewDrawnLines, setPreviewDrawnLines] = useState<DrawnLine[]>([])

  function commitAdvDrawnLines(nextLines: DrawnLine[]) {
    advDrawnLinesRef.current = nextLines
    setAdvDrawnLines(nextLines)
  }
  const [advLineCounter, setAdvLineCounter] = useState(1)
  const [advSelection, setAdvSelection] = useState<SelectionGrid | null>(null)
  const [advSelectedPanels, setAdvSelectedPanels] = useState<string[]>([])
  const [targetProcessorIndex, setTargetProcessorIndex] = useState(1)
  const [targetPort, setTargetPort] = useState(1)
  const [enforcePortLimit, setEnforcePortLimit] = useState(true)
  const [portLimitWarning, setPortLimitWarning] = useState<string | undefined>()
  const [customPortMap, setCustomPortMap] = useState<Record<string, { keys: string[]; presetId: TopologyPresetId; summary: SmartChainSummary }>>({})
  const [smartSummary, setSmartSummary] = useState<SmartChainSummary[]>([])
  const [unroutedPanels, setUnroutedPanels] = useState(0)
  const [lastAppliedPreset, setLastAppliedPreset] = useState<{ presetId: TopologyPresetId; selection: SelectionGrid } | null>(null)
  const [extraRigUnits, setExtraRigUnits] = useState<ProcessorRigUnit[]>([])
  const [activeRigIndex, setActiveRigIndex] = useState(1)
  const advCaptureRef = useRef<(() => SentPixelMapPayload | null) | null>(null)
  const refreshRateHz = pixelSettings.processorRefreshRateHz ?? 60
  const bitDepth: ColorBitDepth = pixelSettings.processorBitDepth ?? 8
  const smartMode: TopologyRoutingMode = pixelSettings.smartTopologyMode ?? 'auto-port'
  const zoneSplitMode: ProcessorZoneSplitMode = pixelSettings.processorZoneSplitMode ?? 'left-right'

  const rigUnits = useMemo(() => {
    const primaryUnit: ProcessorRigUnit = {
      id: 'proc-1',
      name: 'Processor 1',
      model: processorPlan.model,
      maximumPixels: processorPlan.maximumPixels,
      maximumPixelsPerPort: processorPlan.maximumPixelsPerPort,
      outputPorts: pixelSettings.dataPorts,
      sparePorts: pixelSettings.sparePorts,
      refreshRateHz,
      bitDepth,
    }
    const rawUnits = mappingScope === 'multi-display' ? [primaryUnit] : [primaryUnit, ...extraRigUnits]
    return resolveRigUnits(rawUnits)
  }, [
    mappingScope,
    processorPlan.model,
    processorPlan.maximumPixels,
    processorPlan.maximumPixelsPerPort,
    pixelSettings.dataPorts,
    pixelSettings.sparePorts,
    refreshRateHz,
    bitDepth,
    extraRigUnits,
  ])

  const clampedActiveRigIndex = Math.max(1, Math.min(activeRigIndex, rigUnits.length))
  const clampedTargetProcIndex = Math.max(1, Math.min(targetProcessorIndex, rigUnits.length))
  const editedRigUnit = rigUnits[clampedActiveRigIndex - 1] ?? rigUnits[0]
  const targetRigUnit = rigUnits[clampedTargetProcIndex - 1] ?? rigUnits[0]
  const availableActivePorts = targetRigUnit.activePorts
  const clampedTargetPort = Math.max(1, Math.min(targetPort, availableActivePorts))

  function resetCanvasRouting() {
    commitAdvDrawnLines([])
    setPreviewDrawnLines([])
    setAdvLineCounter(1)
    setAdvSelection(null)
    setAdvSelectedPanels([])
    setCustomPortMap({})
    setPortLimitWarning(undefined)
    setSmartSummary([])
    setUnroutedPanels(0)
    setLastAppliedPreset(null)
  }

  function toMultiDisplaySource(pick: SentPixelMapPayload): MultiDisplaySource {
    const snap = pick.snapshot
    const cols = snap?.screen.cabinetColumns ?? pick.columns
    const rows = snap?.screen.cabinetRows ?? pick.rows
    const cabPxW = snap?.screen.cabinetPixelWidth ?? pick.cabinetPixelWidth ?? Math.max(1, Math.round(pick.widthPx / Math.max(1, cols)))
    const cabPxH = snap?.screen.cabinetPixelHeight ?? pick.cabinetPixelHeight ?? Math.max(1, Math.round(pick.heightPx / Math.max(1, rows)))
    const cabWM = snap?.screen.cabinetWidthM ?? pick.cabinetWidthM ?? 0.5
    const cabHM = snap?.screen.cabinetHeightM ?? pick.cabinetHeightM ?? 0.5
    return {
      key: pick.id,
      label: pick.label,
      columns: cols,
      rows,
      cabPxW,
      cabPxH,
      cabWidthM: cabWM,
      cabHeightM: cabHM,
      disabledPanels: snap?.settings.disabledPanels ?? pick.disabledPanels,
      mergedPanels: snap?.settings.mergedPanels ?? [],
    }
  }

  const resolvedRef = useMemo(() => {
    const activeSource: MultiDisplaySource = {
      key: 'active',
      label: activeRef.screen.name,
      columns: activeRef.screen.cabinetColumns,
      rows: activeRef.screen.cabinetRows,
      cabPxW: activeRef.screen.cabinetPixelWidth ?? 128,
      cabPxH: activeRef.screen.cabinetPixelHeight ?? 128,
      cabWidthM: activeRef.screen.cabinetWidthM ?? 0.5,
      cabHeightM: activeRef.screen.cabinetHeightM ?? 0.5,
      disabledPanels: activeRef.disabledPanels,
      mergedPanels: activeRef.mergedPanels,
    }

    if (mappingScope === 'multi-display') {
      const pickedSources: MultiDisplaySource[] = []
      for (const key of selectedDisplayKeys) {
        if (key === 'active') {
          pickedSources.push(activeSource)
        } else {
          const match = sentPixelMaps.find((item) => item.id === key)
            ?? (loadedWiringRef && loadedWiringRef.id === key ? loadedWiringRef : undefined)
          if (match) pickedSources.push(toMultiDisplaySource(match))
        }
      }
      const composite = buildCompositeMultiDisplayGrid(pickedSources.length > 0 ? pickedSources : [activeSource])
      const app: PixelMapAppearance = {
        ...activeRef.appearance,
        oneLineText: composite.label,
      }
      const compositeCounts = summarizePanelCounts({
        columns: composite.columns,
        rows: composite.rows,
        disabledPanels: composite.disabledPanels,
        mergedPanels: composite.mergedPanels,
      })
      const specLines = buildSpecificationLines({
        widthMeters: composite.widthM,
        heightMeters: composite.heightM,
        unit: activeRef.unit,
        columns: composite.columns,
        rows: composite.rows,
        totalPanels: compositeCounts.totalPanels,
        enabledPanels: compositeCounts.enabledPanels,
        widthPixels: composite.columns * composite.cabPxW,
        heightPixels: composite.rows * composite.cabPxH,
        oneLineText: app.oneLineText,
        format: app.specificationFormat,
      })
      return {
        label: composite.label,
        columns: composite.columns,
        rows: composite.rows,
        cabPxW: composite.cabPxW,
        cabPxH: composite.cabPxH,
        cabWidthM: composite.cabWidthM,
        cabHeightM: composite.cabHeightM,
        widthM: composite.widthM,
        heightM: composite.heightM,
        unit: activeRef.unit,
        appearance: app,
        specLines,
        disabledPanels: composite.disabledPanels,
        mergedPanels: composite.mergedPanels,
        regions: composite.regions as DisplayRegionInfo[],
        mixedResolutionWarning: composite.mixedResolutionWarning,
        screen: {
          ...activeRef.screen,
          name: composite.label,
          widthM: composite.widthM,
          heightM: composite.heightM,
          cabinetColumns: composite.columns,
          cabinetRows: composite.rows,
          cabinetWidthM: composite.cabWidthM,
          cabinetHeightM: composite.cabHeightM,
          cabinetPixelWidth: composite.cabPxW,
          cabinetPixelHeight: composite.cabPxH,
        },
      }
    }

    const pick = referenceChoice === 'loaded' && loadedWiringRef
      ? loadedWiringRef
      : sentPixelMaps.find((item) => item.id === referenceChoice)

    if (!pick) {
      return {
        label: activeRef.screen.name,
        columns: activeRef.screen.cabinetColumns,
        rows: activeRef.screen.cabinetRows,
        cabPxW: activeRef.screen.cabinetPixelWidth ?? 128,
        cabPxH: activeRef.screen.cabinetPixelHeight ?? 128,
        cabWidthM: activeRef.screen.cabinetWidthM ?? 0.5,
        cabHeightM: activeRef.screen.cabinetHeightM ?? 0.5,
        widthM: activeRef.screen.widthM,
        heightM: activeRef.screen.heightM,
        unit: activeRef.unit,
        appearance: activeRef.appearance,
        specLines: activeRef.specLines,
        disabledPanels: activeRef.disabledPanels,
        mergedPanels: activeRef.mergedPanels,
        regions: [] as DisplayRegionInfo[],
        mixedResolutionWarning: undefined as string | undefined,
        screen: activeRef.screen,
      }
    }

    const snap = pick.snapshot
    const cols = snap?.screen.cabinetColumns ?? pick.columns
    const rows = snap?.screen.cabinetRows ?? pick.rows
    const cabPxW = snap?.screen.cabinetPixelWidth ?? pick.cabinetPixelWidth ?? Math.max(1, Math.round(pick.widthPx / Math.max(1, cols)))
    const cabPxH = snap?.screen.cabinetPixelHeight ?? pick.cabinetPixelHeight ?? Math.max(1, Math.round(pick.heightPx / Math.max(1, rows)))
    const cabWM = snap?.screen.cabinetWidthM ?? pick.cabinetWidthM ?? 0.5
    const cabHM = snap?.screen.cabinetHeightM ?? pick.cabinetHeightM ?? 0.5
    const wM = snap?.screen.widthM ?? pick.widthM ?? cols * cabWM
    const hM = snap?.screen.heightM ?? pick.heightM ?? rows * cabHM
    const u = snap?.unit ?? pick.unit ?? activeRef.unit
    const app = snap?.appearance ?? createDefaultAppearance(pick.label)
    const pickDisabled = snap?.settings.disabledPanels ?? pick.disabledPanels
    const pickMerged = snap?.settings.mergedPanels ?? []
    const pickCounts = summarizePanelCounts({
      columns: cols,
      rows,
      disabledPanels: pickDisabled,
      mergedPanels: pickMerged,
    })
    const specLines = buildSpecificationLines({
      widthMeters: wM,
      heightMeters: hM,
      unit: u,
      columns: cols,
      rows,
      totalPanels: pickCounts.totalPanels,
      enabledPanels: pickCounts.enabledPanels,
      widthPixels: cols * cabPxW,
      heightPixels: rows * cabPxH,
      oneLineText: app.oneLineText,
      format: app.specificationFormat,
    })
    return {
      label: pick.label,
      columns: cols,
      rows,
      cabPxW,
      cabPxH,
      cabWidthM: cabWM,
      cabHeightM: cabHM,
      widthM: wM,
      heightM: hM,
      unit: u,
      appearance: app,
      specLines,
      disabledPanels: snap?.settings.disabledPanels ?? pick.disabledPanels,
      mergedPanels: snap?.settings.mergedPanels ?? [],
      regions: [] as DisplayRegionInfo[],
      mixedResolutionWarning: undefined as string | undefined,
      screen: snap?.screen ?? {
        ...activeRef.screen,
        name: pick.label,
        widthM: wM,
        heightM: hM,
        cabinetColumns: cols,
        cabinetRows: rows,
        cabinetWidthM: cabWM,
        cabinetHeightM: cabHM,
        cabinetPixelWidth: cabPxW,
        cabinetPixelHeight: cabPxH,
      },
    }
  }, [mappingScope, selectedDisplayKeys, referenceChoice, loadedWiringRef, sentPixelMaps, activeRef])

  const targetProcOtherPortsPixels = useMemo(() => {
    let total = 0
    for (const item of smartSummary) {
      const pIdx = item.processorIndex ?? 1
      if (pIdx === clampedTargetProcIndex && item.portNumber !== clampedTargetPort) {
        total += item.pixels
      }
    }
    return total
  }, [smartSummary, clampedTargetProcIndex, clampedTargetPort])

  const targetPortBudgetPx = useMemo(() => {
    const portCap = targetRigUnit.effectivePixelsPerPort
    const totalCap = targetRigUnit.effectiveMaximumPixels
    if (totalCap > 0) {
      const procRemaining = Math.max(0, totalCap - targetProcOtherPortsPixels)
      return portCap > 0 ? Math.min(portCap, procRemaining) : procRemaining
    }
    return portCap
  }, [targetRigUnit.effectivePixelsPerPort, targetRigUnit.effectiveMaximumPixels, targetProcOtherPortsPixels])

  const portSelectionCapacity = useMemo(
    () =>
      calculateTileSelectionCapacity({
        selectedKeys: advSelectedPanels,
        columns: resolvedRef.columns,
        rows: resolvedRef.rows,
        panelPxWidth: resolvedRef.cabPxW,
        panelPxHeight: resolvedRef.cabPxH,
        disabledPanels: resolvedRef.disabledPanels,
        mergedPanels: resolvedRef.mergedPanels,
        maxPixelsPerPort: targetRigUnit.effectivePixelsPerPort,
      }),
    [
      advSelectedPanels,
      resolvedRef.columns,
      resolvedRef.rows,
      resolvedRef.cabPxW,
      resolvedRef.cabPxH,
      resolvedRef.disabledPanels,
      resolvedRef.mergedPanels,
      targetRigUnit.effectivePixelsPerPort,
    ],
  )

  function getLinePanelKeys(line: DrawnLine): string[] {
    if (line.panelKeys && line.panelKeys.length > 0) return line.panelKeys
    return traceSegmentPanelKeys({
      x1: line.x1,
      y1: line.y1,
      x2: line.x2,
      y2: line.y2,
      panelPxWidth: resolvedRef.cabPxW,
      panelPxHeight: resolvedRef.cabPxH,
      columns: resolvedRef.columns,
      rows: resolvedRef.rows,
      disabledPanels: resolvedRef.disabledPanels,
      mergedPanels: resolvedRef.mergedPanels,
    })
  }

  function collectPortPanelKeys(lines: DrawnLine[], procIndex: number, portNum: number): string[] {
    const entry = customPortMap[`${procIndex}:${portNum}`]
    const seen = new Set<string>(entry?.keys ?? [])
    const keys = [...seen]
    for (const line of lines) {
      if ((line.processorIndex ?? 1) !== procIndex || (line.portNumber ?? line.startNumber) !== portNum) continue
      for (const k of getLinePanelKeys(line)) {
        if (seen.has(k)) continue
        seen.add(k)
        keys.push(k)
      }
    }
    return keys
  }

  function computeOccupiedOwners(
    lines: DrawnLine[],
    portMap: Record<string, { keys: string[]; presetId: TopologyPresetId; summary: SmartChainSummary }>,
  ) {
    const owners = new Map<string, { procIndex: number; portNum: number }>()
    for (const line of lines) {
      const procIndex = line.processorIndex ?? 1
      const portNum = line.portNumber ?? line.startNumber ?? 1
      for (const key of getLinePanelKeys(line)) {
        if (!owners.has(key)) owners.set(key, { procIndex, portNum })
      }
    }
    for (const [entryKey, entry] of Object.entries(portMap)) {
      const [pStr, portStr] = entryKey.split(':')
      const procIndex = Number(pStr) || 1
      const portNum = Number(portStr) || 1
      for (const key of entry.keys) {
        if (!owners.has(key)) owners.set(key, { procIndex, portNum })
      }
    }
    return owners
  }

  function findPortHead(lines: DrawnLine[], procIndex: number, portNum: number) {
    let lastLine: DrawnLine | undefined
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      const l = lines[i]
      if ((l.processorIndex ?? 1) === procIndex && (l.portNumber ?? l.startNumber) === portNum) {
        lastLine = l
        break
      }
    }
    if (!lastLine) return null
    const col = Math.max(0, Math.min(resolvedRef.columns - 1, Math.floor(lastLine.x2 / Math.max(1, resolvedRef.cabPxW))))
    const row = Math.max(0, Math.min(resolvedRef.rows - 1, Math.floor(lastLine.y2 / Math.max(1, resolvedRef.cabPxH))))
    return getTileCenterCoords(col, row, resolvedRef.cabPxW, resolvedRef.cabPxH, resolvedRef.mergedPanels)
  }

  const occupiedPanelOwners = useMemo(
    () => computeOccupiedOwners(advDrawnLines, customPortMap),
    [advDrawnLines, customPortMap, resolvedRef],
  )

  const activePortHead = useMemo(
    () => findPortHead(advDrawnLines, clampedTargetProcIndex, clampedTargetPort),
    [advDrawnLines, clampedTargetProcIndex, clampedTargetPort, resolvedRef],
  )

  function validateOrderedKeysForPort(
    orderedKeys: string[],
    startsFromOwnHead: boolean,
    currentLines: DrawnLine[] = advDrawnLinesRef.current,
    currentOwners: Map<string, { procIndex: number; portNum: number }> = occupiedPanelOwners,
  ): { ok: true; newKeys: string[]; combinedKeys: string[] } | { ok: false; reason: string } {
    const disabledSet = new Set(resolvedRef.disabledPanels)
    const keysToCheck = startsFromOwnHead ? orderedKeys.slice(1) : orderedKeys
    const seenNew = new Set<string>()

    for (const k of keysToCheck) {
      if (disabledSet.has(k)) {
        return { ok: false, reason: 'Disabled LED cabinet cannot receive a data signal patch.' }
      }
      if (seenNew.has(k)) {
        return { ok: false, reason: 'Data path cannot loop back onto itself — only 1 data patch allowed per panel.' }
      }
      seenNew.add(k)
      const owner = currentOwners.get(k)
      if (owner) {
        const ownerLabel = rigUnits.length > 1 ? `P${owner.procIndex}·Port ${owner.portNum}` : `Port ${owner.portNum}`
        const [cStr, rStr] = k.split(',')
        return {
          ok: false,
          reason: `Cabinet ${Number(rStr) + 1},${Number(cStr) + 1} already has a data patch (${ownerLabel}) — only 1 data patch allowed per LED panel.`,
        }
      }
    }

    const existingKeys = collectPortPanelKeys(currentLines, clampedTargetProcIndex, clampedTargetPort)
    const combinedKeys = [...new Set([...existingKeys, ...keysToCheck])]
    const candidateCap = calculateTileSelectionCapacity({
      selectedKeys: combinedKeys,
      columns: resolvedRef.columns,
      rows: resolvedRef.rows,
      panelPxWidth: resolvedRef.cabPxW,
      panelPxHeight: resolvedRef.cabPxH,
      disabledPanels: resolvedRef.disabledPanels,
      mergedPanels: resolvedRef.mergedPanels,
      maxPixelsPerPort: targetRigUnit.effectivePixelsPerPort,
    })
    const portPrefix = rigUnits.length > 1 ? `P${clampedTargetProcIndex}·Port ${clampedTargetPort}` : `Port ${clampedTargetPort}`
    const hasCap = targetRigUnit.effectivePixelsPerPort > 0 || targetRigUnit.effectiveMaximumPixels > 0
    const budgetPx = targetPortBudgetPx
    if (enforcePortLimit && hasCap && keysToCheck.length > 0 && candidateCap.totalPixels > budgetPx) {
      return {
        ok: false,
        reason: `${portPrefix} budget (${budgetPx.toLocaleString()} px free) exceeded by ${(candidateCap.totalPixels - budgetPx).toLocaleString()} px — switch to another port or draw a shorter span.`,
      }
    }
    return { ok: true, newKeys: keysToCheck, combinedKeys }
  }

  const previewInspection = useMemo(() => {
    if (previewDrawnLines.length === 0) return { capacity: null, conflict: undefined as string | undefined }
    const orderedKeys: string[] = []
    const seen = new Set<string>()
    for (const line of previewDrawnLines) {
      for (const k of getLinePanelKeys(line)) {
        if (seen.has(k)) continue
        seen.add(k)
        orderedKeys.push(k)
      }
    }
    const startsFromOwnHead = Boolean(activePortHead && orderedKeys[0] === activePortHead.key)
    const validation = validateOrderedKeysForPort(orderedKeys, startsFromOwnHead)
    const existing = collectPortPanelKeys(advDrawnLines, clampedTargetProcIndex, clampedTargetPort)
    const addedKeys = startsFromOwnHead ? orderedKeys.slice(1) : orderedKeys
    const combined = [...new Set([...existing, ...addedKeys])]
    const capacity = calculateTileSelectionCapacity({
      selectedKeys: combined,
      columns: resolvedRef.columns,
      rows: resolvedRef.rows,
      panelPxWidth: resolvedRef.cabPxW,
      panelPxHeight: resolvedRef.cabPxH,
      disabledPanels: resolvedRef.disabledPanels,
      mergedPanels: resolvedRef.mergedPanels,
      maxPixelsPerPort: targetRigUnit.effectivePixelsPerPort,
    })
    return { capacity, conflict: validation.ok ? undefined : validation.reason }
  }, [
    previewDrawnLines,
    advDrawnLines,
    customPortMap,
    occupiedPanelOwners,
    activePortHead,
    clampedTargetProcIndex,
    clampedTargetPort,
    resolvedRef,
    targetRigUnit.effectivePixelsPerPort,
    targetRigUnit.effectiveMaximumPixels,
    enforcePortLimit,
    targetPortBudgetPx,
  ])
  const previewCapacity = previewInspection.capacity
  const previewConflict = previewInspection.conflict

  function syncPortSummaryAfterManualEdit(nextLines: DrawnLine[], affectedProc: number, affectedPort: number) {
    const remainingKeys = collectPortPanelKeys(nextLines, affectedProc, affectedPort)
    const remainingLinesForPort = nextLines.filter(
      (line) => (line.processorIndex ?? 1) === affectedProc && (line.portNumber ?? line.startNumber) === affectedPort,
    )
    setSmartSummary((current) => {
      const filtered = current.filter(
        (item) => !((item.processorIndex ?? 1) === affectedProc && item.portNumber === affectedPort),
      )
      if (remainingLinesForPort.length === 0 || remainingKeys.length === 0) {
        return filtered
      }
      const unit = rigUnits.find((u) => u.index === affectedProc) ?? targetRigUnit
      const cap = calculateTileSelectionCapacity({
        selectedKeys: remainingKeys,
        columns: resolvedRef.columns,
        rows: resolvedRef.rows,
        panelPxWidth: resolvedRef.cabPxW,
        panelPxHeight: resolvedRef.cabPxH,
        disabledPanels: resolvedRef.disabledPanels,
        mergedPanels: resolvedRef.mergedPanels,
        maxPixelsPerPort: unit.effectivePixelsPerPort,
      })
      const updatedEntry: SmartChainSummary = {
        portNumber: affectedPort,
        processorIndex: affectedProc,
        processorName: unit.name,
        panelCount: cap.panelCount,
        pixels: cap.totalPixels,
        color: remainingLinesForPort[0]?.color ?? getPortColor(affectedPort, affectedProc),
      }
      return [...filtered, updatedEntry].sort(
        (a, b) => (a.processorIndex ?? 1) - (b.processorIndex ?? 1) || a.portNumber - b.portNumber,
      )
    })
  }

  function handleAddManualLines(rawLines: DrawnLine[]) {
    if (rawLines.length === 0) return
    const orderedKeys: string[] = []
    const seen = new Set<string>()
    for (const line of rawLines) {
      for (const k of getLinePanelKeys(line)) {
        if (seen.has(k)) continue
        seen.add(k)
        orderedKeys.push(k)
      }
    }
    if (orderedKeys.length === 0) return

    const currentLines = advDrawnLinesRef.current
    const currentHead = findPortHead(currentLines, clampedTargetProcIndex, clampedTargetPort)
    const currentOwners = computeOccupiedOwners(currentLines, customPortMap)
    const startsFromOwnHead = Boolean(currentHead && orderedKeys[0] === currentHead.key)
    const validation = validateOrderedKeysForPort(orderedKeys, startsFromOwnHead, currentLines, currentOwners)
    if (!validation.ok) {
      setPortLimitWarning(validation.reason)
      return
    }
    if (startsFromOwnHead && orderedKeys.length === 1) {
      setPortLimitWarning(undefined)
      return
    }

    const lineColor = advDrawing.autoPortColor !== false
      ? getPortColor(clampedTargetPort, clampedTargetProcIndex)
      : rawLines[0].color
    const badgeText = rigUnits.length > 1 ? `P${clampedTargetProcIndex}·${clampedTargetPort}` : `P${clampedTargetPort}`

    // Replace a lone 1-cabinet start anchor dot seamlessly when chaining forward from it
    const lastIdx = currentLines.length - 1
    const lastLine = lastIdx >= 0 ? currentLines[lastIdx] : undefined
    const replacingAnchorDot = Boolean(
      startsFromOwnHead &&
      lastLine &&
      (lastLine.processorIndex ?? 1) === clampedTargetProcIndex &&
      (lastLine.portNumber ?? lastLine.startNumber) === clampedTargetPort &&
      lastLine.x1 === lastLine.x2 &&
      lastLine.y1 === lastLine.y2,
    )
    const baseLines = replacingAnchorDot ? currentLines.slice(0, -1) : currentLines
    const hasExistingBadge = baseLines.some(
      (line) =>
        (line.processorIndex ?? 1) === clampedTargetProcIndex &&
        (line.portNumber ?? line.startNumber) === clampedTargetPort &&
        (line.startNumber !== undefined || Boolean(line.badgeLabel)),
    )

    const enriched: DrawnLine[] = rawLines.map((rawLine, idx) => ({
      ...rawLine,
      color: lineColor,
      portNumber: clampedTargetPort,
      processorIndex: clampedTargetProcIndex,
      panelKeys: getLinePanelKeys(rawLine),
      ...(idx === 0 && !hasExistingBadge
        ? { startNumber: clampedTargetPort, badgeLabel: badgeText }
        : {}),
    }))

    const nextLines = [...baseLines, ...enriched]
    commitAdvDrawnLines(nextLines)
    setPortLimitWarning(undefined)
    syncPortSummaryAfterManualEdit(nextLines, clampedTargetProcIndex, clampedTargetPort)
  }

  function handleCanvasClickCell(cell: { col: number; row: number; x: number; y: number }) {
    const clickedTile = getTileCenterCoords(cell.col, cell.row, resolvedRef.cabPxW, resolvedRef.cabPxH, resolvedRef.mergedPanels)
    const currentHead = findPortHead(advDrawnLinesRef.current, clampedTargetProcIndex, clampedTargetPort)
    const lineColor = advDrawing.autoPortColor !== false
      ? getPortColor(clampedTargetPort, clampedTargetProcIndex)
      : advDrawing.color
    if (!currentHead) {
      handleAddManualLines([{
        x1: clickedTile.x,
        y1: clickedTile.y,
        x2: clickedTile.x,
        y2: clickedTile.y,
        color: lineColor,
        width: advDrawing.width,
        arrowStart: false,
        arrowEnd: false,
        panelKeys: [clickedTile.key],
      }])
      return
    }
    if (clickedTile.key === currentHead.key) return

    const isDirectNeighbor =
      (clickedTile.row === currentHead.row && (clickedTile.col === currentHead.col + currentHead.colSpan || clickedTile.col + clickedTile.colSpan === currentHead.col)) ||
      (clickedTile.col === currentHead.col && (clickedTile.row === currentHead.row + currentHead.rowSpan || clickedTile.row + clickedTile.rowSpan === currentHead.row))
    handleAddManualLines([{
      x1: currentHead.x,
      y1: currentHead.y,
      x2: clickedTile.x,
      y2: clickedTile.y,
      color: lineColor,
      width: advDrawing.width,
      arrowStart: advDrawing.arrowStart,
      arrowEnd: advDrawing.arrowEnd,
      panelKeys: [currentHead.key, clickedTile.key],
      ...(!isDirectNeighbor ? { isContinuityLink: true } : {}),
    }])
  }

  function handleArrowStep(dx: number, dy: number) {
    const currentLines = advDrawnLinesRef.current
    const currentHead = findPortHead(currentLines, clampedTargetProcIndex, clampedTargetPort)
    const currentOwners = computeOccupiedOwners(currentLines, customPortMap)
    const lineColor = advDrawing.autoPortColor !== false
      ? getPortColor(clampedTargetPort, clampedTargetProcIndex)
      : advDrawing.color
    const badgeText = rigUnits.length > 1 ? `P${clampedTargetProcIndex}·${clampedTargetPort}` : `P${clampedTargetPort}`

    if (!currentHead) {
      const disabledSet = new Set(resolvedRef.disabledPanels)
      let startTile: ReturnType<typeof getTileCenterCoords> | null = null
      for (let r = 0; r < resolvedRef.rows && !startTile; r += 1) {
        for (let c = 0; c < resolvedRef.columns; c += 1) {
          const tile = getTileCenterCoords(c, r, resolvedRef.cabPxW, resolvedRef.cabPxH, resolvedRef.mergedPanels)
          if (!disabledSet.has(tile.key) && !currentOwners.has(tile.key)) {
            startTile = tile
            break
          }
        }
      }
      if (!startTile) {
        setPortLimitWarning('All active cabinets already have a data patch — clear a port before patching.')
        return
      }
      const nextCol = dx > 0 ? startTile.col + startTile.colSpan : dx < 0 ? startTile.col - 1 : startTile.col
      const nextRow = dy > 0 ? startTile.row + startTile.rowSpan : dy < 0 ? startTile.row - 1 : startTile.row
      if (nextCol >= 0 && nextCol < resolvedRef.columns && nextRow >= 0 && nextRow < resolvedRef.rows) {
        const nextTile = getTileCenterCoords(nextCol, nextRow, resolvedRef.cabPxW, resolvedRef.cabPxH, resolvedRef.mergedPanels)
        const validation = validateOrderedKeysForPort([startTile.key, nextTile.key], false, currentLines, currentOwners)
        if (validation.ok) {
          handleAddManualLines([{
            x1: startTile.x,
            y1: startTile.y,
            x2: nextTile.x,
            y2: nextTile.y,
            color: lineColor,
            width: advDrawing.width,
            arrowStart: advDrawing.arrowStart,
            arrowEnd: advDrawing.arrowEnd,
            panelKeys: [startTile.key, nextTile.key],
          }])
          return
        }
      }
      handleAddManualLines([{
        x1: startTile.x,
        y1: startTile.y,
        x2: startTile.x,
        y2: startTile.y,
        color: lineColor,
        width: advDrawing.width,
        arrowStart: false,
        arrowEnd: false,
        panelKeys: [startTile.key],
      }])
      return
    }

    const nextCol = dx > 0 ? currentHead.col + currentHead.colSpan : dx < 0 ? currentHead.col - 1 : currentHead.col
    const nextRow = dy > 0 ? currentHead.row + currentHead.rowSpan : dy < 0 ? currentHead.row - 1 : currentHead.row
    if (nextCol < 0 || nextCol >= resolvedRef.columns || nextRow < 0 || nextRow >= resolvedRef.rows) {
      setPortLimitWarning('Reached edge of LED screen — turn along another axis or switch port.')
      return
    }
    const nextTile = getTileCenterCoords(nextCol, nextRow, resolvedRef.cabPxW, resolvedRef.cabPxH, resolvedRef.mergedPanels)
    const validation = validateOrderedKeysForPort([currentHead.key, nextTile.key], true, currentLines, currentOwners)
    if (!validation.ok) {
      setPortLimitWarning(validation.reason)
      return
    }

    let lastPortLineIdx = -1
    for (let i = currentLines.length - 1; i >= 0; i -= 1) {
      const l = currentLines[i]
      if ((l.processorIndex ?? 1) === clampedTargetProcIndex && (l.portNumber ?? l.startNumber) === clampedTargetPort) {
        lastPortLineIdx = i
        break
      }
    }
    const lastLine = lastPortLineIdx >= 0 ? currentLines[lastPortLineIdx] : undefined
    if (lastLine) {
      const isDot = lastLine.x1 === lastLine.x2 && lastLine.y1 === lastLine.y2
      const segDx = lastLine.x2 - lastLine.x1
      const segDy = lastLine.y2 - lastLine.y1
      const sameHorizontal = !isDot && !lastLine.isContinuityLink && dy === 0 && segDy === 0 && Math.sign(segDx) === Math.sign(dx)
      const sameVertical = !isDot && !lastLine.isContinuityLink && dx === 0 && segDx === 0 && Math.sign(segDy) === Math.sign(dy)
      if (isDot || sameHorizontal || sameVertical) {
        const updatedLine: DrawnLine = {
          ...lastLine,
          x2: nextTile.x,
          y2: nextTile.y,
          arrowEnd: advDrawing.arrowEnd,
          panelKeys: [...new Set([...(getLinePanelKeys(lastLine)), nextTile.key])],
        }
        const nextLines = currentLines.map((item, idx) => (idx === lastPortLineIdx ? updatedLine : item))
        commitAdvDrawnLines(nextLines)
        setPortLimitWarning(undefined)
        syncPortSummaryAfterManualEdit(nextLines, clampedTargetProcIndex, clampedTargetPort)
        return
      }
    }

    const hasBadge = currentLines.some(
      (line) =>
        (line.processorIndex ?? 1) === clampedTargetProcIndex &&
        (line.portNumber ?? line.startNumber) === clampedTargetPort &&
        (line.startNumber !== undefined || Boolean(line.badgeLabel)),
    )
    const nextSegment: DrawnLine = {
      x1: currentHead.x,
      y1: currentHead.y,
      x2: nextTile.x,
      y2: nextTile.y,
      color: lineColor,
      width: advDrawing.width,
      arrowStart: false,
      arrowEnd: advDrawing.arrowEnd,
      portNumber: clampedTargetPort,
      processorIndex: clampedTargetProcIndex,
      panelKeys: [currentHead.key, nextTile.key],
      ...(!hasBadge ? { startNumber: clampedTargetPort, badgeLabel: badgeText } : {}),
    }
    const nextLines = [...currentLines, nextSegment]
    commitAdvDrawnLines(nextLines)
    setPortLimitWarning(undefined)
    syncPortSummaryAfterManualEdit(nextLines, clampedTargetProcIndex, clampedTargetPort)
  }

  function handleStepBack() {
    const currentLines = advDrawnLinesRef.current
    let lastPortLineIdx = -1
    for (let i = currentLines.length - 1; i >= 0; i -= 1) {
      const l = currentLines[i]
      if ((l.processorIndex ?? 1) === clampedTargetProcIndex && (l.portNumber ?? l.startNumber) === clampedTargetPort) {
        lastPortLineIdx = i
        break
      }
    }
    if (lastPortLineIdx < 0) return
    const targetLine = currentLines[lastPortLineIdx]
    const keys = getLinePanelKeys(targetLine)
    const earlierPortLineExists = currentLines.some(
      (l, idx) => idx < lastPortLineIdx && (l.processorIndex ?? 1) === clampedTargetProcIndex && (l.portNumber ?? l.startNumber) === clampedTargetPort,
    )

    let nextLines: DrawnLine[]
    if (keys.length > 2) {
      const trimmedKeys = keys.slice(0, -1)
      const [cStr, rStr] = trimmedKeys[trimmedKeys.length - 1].split(',')
      const tailTile = getTileCenterCoords(Number(cStr), Number(rStr), resolvedRef.cabPxW, resolvedRef.cabPxH, resolvedRef.mergedPanels)
      const shortened: DrawnLine = { ...targetLine, x2: tailTile.x, y2: tailTile.y, panelKeys: trimmedKeys }
      nextLines = currentLines.map((item, idx) => (idx === lastPortLineIdx ? shortened : item))
    } else if (keys.length === 2 && !earlierPortLineExists) {
      const anchorOnly: DrawnLine = {
        ...targetLine,
        x2: targetLine.x1,
        y2: targetLine.y1,
        arrowEnd: false,
        panelKeys: [keys[0]],
      }
      nextLines = currentLines.map((item, idx) => (idx === lastPortLineIdx ? anchorOnly : item))
    } else {
      nextLines = currentLines.filter((_, idx) => idx !== lastPortLineIdx)
    }
    commitAdvDrawnLines(nextLines)
    setPortLimitWarning(undefined)
    syncPortSummaryAfterManualEdit(nextLines, clampedTargetProcIndex, clampedTargetPort)
  }

  function handleUndoManualLine() {
    const currentLines = advDrawnLinesRef.current
    if (currentLines.length === 0) return
    const removed = currentLines[currentLines.length - 1]
    const nextLines = currentLines.slice(0, -1)
    commitAdvDrawnLines(nextLines)
    setPortLimitWarning(undefined)
    const remProc = removed.processorIndex ?? 1
    const remPort = removed.portNumber ?? removed.startNumber
    if (remPort !== undefined) {
      syncPortSummaryAfterManualEdit(nextLines, remProc, remPort)
    }
  }

  function handleAdvSelectedPanelsChange(candidateKeys: string[]) {
    const budgetPx = targetPortBudgetPx
    const portPrefix = rigUnits.length > 1 ? `P${clampedTargetProcIndex}·Port ${clampedTargetPort}` : `Port ${clampedTargetPort}`
    if (smartMode === 'custom-port' && enforcePortLimit && budgetPx >= 0 && (targetRigUnit.effectivePixelsPerPort > 0 || targetRigUnit.effectiveMaximumPixels > 0) && candidateKeys.length > 0) {
      const fitted = fitSelectionToPortLimit({
        candidateKeys,
        previousKeys: advSelectedPanels,
        columns: resolvedRef.columns,
        rows: resolvedRef.rows,
        panelPxWidth: resolvedRef.cabPxW,
        panelPxHeight: resolvedRef.cabPxH,
        disabledPanels: resolvedRef.disabledPanels,
        mergedPanels: resolvedRef.mergedPanels,
        maxPixelsPerPort: Math.max(1, budgetPx),
      })
      const acceptedKeys = budgetPx === 0 ? [] : fitted.acceptedKeys
      const blocked = candidateKeys.length - acceptedKeys.length
      setAdvSelectedPanels(acceptedKeys)
      if (blocked > 0) {
        const procLimited = targetRigUnit.effectiveMaximumPixels > 0 && budgetPx < targetRigUnit.effectivePixelsPerPort
        const ceilingLabel = procLimited
          ? `${targetRigUnit.name} total capacity (${targetRigUnit.effectiveMaximumPixels.toLocaleString()} px)`
          : `${portPrefix} capacity (${targetRigUnit.effectivePixelsPerPort.toLocaleString()} px @ ${targetRigUnit.refreshRateHz}Hz/${targetRigUnit.bitDepth}b)`
        setPortLimitWarning(`${ceilingLabel} reached — ${blocked} ${blocked === 1 ? 'cabinet' : 'cabinets'} excluded.`)
      } else {
        setPortLimitWarning(undefined)
      }
      return
    }
    setAdvSelectedPanels(candidateKeys)
    setPortLimitWarning(undefined)
  }

  function runCustomPortRouting(
    procIndex: number,
    portNum: number,
    presetId: TopologyPresetId,
    candidateKeys: string[],
    budgetPx: number,
    existingLines: DrawnLine[],
    prevCustomMap: Record<string, { keys: string[]; presetId: TopologyPresetId; summary: SmartChainSummary }>,
  ) {
    const unitForProc = rigUnits.find((u) => u.index === procIndex) ?? targetRigUnit
    const hasCeiling = unitForProc.effectivePixelsPerPort > 0 || unitForProc.effectiveMaximumPixels > 0
    const portLabel = rigUnits.length > 1 ? `P${procIndex}·Port ${portNum}` : `Port ${portNum}`
    const badgeLabel = rigUnits.length > 1 ? `P${procIndex}·${portNum}` : undefined

    const nonOverlappingKeys = candidateKeys.filter((k) => {
      const owner = occupiedPanelOwners.get(k)
      return !owner || (owner.procIndex === procIndex && owner.portNum === portNum)
    })
    if (nonOverlappingKeys.length === 0) {
      setPortLimitWarning(`Selected cabinets already have a data patch on another port — clear that port first (1 data patch per panel).`)
      return
    }

    const fitted = enforcePortLimit && hasCeiling
      ? budgetPx === 0
        ? { acceptedKeys: [] as string[], blockedCount: nonOverlappingKeys.length, acceptedPixels: 0, candidatePixels: 0 }
        : fitSelectionToPortLimit({
            candidateKeys: nonOverlappingKeys,
            previousKeys: nonOverlappingKeys,
            columns: resolvedRef.columns,
            rows: resolvedRef.rows,
            panelPxWidth: resolvedRef.cabPxW,
            panelPxHeight: resolvedRef.cabPxH,
            disabledPanels: resolvedRef.disabledPanels,
            mergedPanels: resolvedRef.mergedPanels,
            maxPixelsPerPort: budgetPx,
          })
      : {
          acceptedKeys: nonOverlappingKeys,
          blockedCount: 0,
          acceptedPixels: 0,
          candidatePixels: 0,
        }

    if (fitted.acceptedKeys.length === 0) {
      setPortLimitWarning(`Selected cabinets exceed ${portLabel} / ${unitForProc.name} budget (${budgetPx.toLocaleString()} px free); switch processor/port or reduce selection.`)
      return
    }

    if (fitted.blockedCount > 0) {
      setPortLimitWarning(`${portLabel} budget (${budgetPx.toLocaleString()} px) reached — routed ${fitted.acceptedKeys.length} cabinets within limit (${fitted.blockedCount} excluded).`)
    } else {
      setPortLimitWarning(undefined)
    }

    const runningLines = existingLines
    const nextMap: Record<string, { keys: string[]; presetId: TopologyPresetId; summary: SmartChainSummary }> = { ...prevCustomMap }
    const currentKey = `${procIndex}:${portNum}`

    const coords = fitted.acceptedKeys.map((k) => {
      const [c, r] = k.split(',').map(Number)
      return { c, r }
    })
    const boundingSelection: SelectionGrid = {
      startCol: Math.min(...coords.map((item) => item.c)),
      endCol: Math.max(...coords.map((item) => item.c)),
      startRow: Math.min(...coords.map((item) => item.r)),
      endRow: Math.max(...coords.map((item) => item.r)),
    }

    const { nextLines, chainsSummary } = buildTopologyLines({
      topologyId: presetId,
      selection: boundingSelection,
      panelPxWidth: resolvedRef.cabPxW,
      panelPxHeight: resolvedRef.cabPxH,
      disabledPanels: resolvedRef.disabledPanels,
      mergedPanels: resolvedRef.mergedPanels,
      existingLines: runningLines,
      lineCounter: portNum,
      color: advDrawing.color,
      width: advDrawing.width,
      useSmartPortSplit: true,
      maxPixelsPerPort: enforcePortLimit && budgetPx > 0 ? budgetPx : undefined,
      includedPanelKeys: fitted.acceptedKeys,
      fixedPortNumber: portNum,
      fixedProcessorIndex: procIndex,
      badgeLabel,
    })

    if (chainsSummary[0]) {
      nextMap[currentKey] = {
        keys: fitted.acceptedKeys,
        presetId,
        summary: {
          ...chainsSummary[0],
          processorIndex: procIndex,
          processorName: unitForProc.name,
        },
      }
    }
    const activeKeysInLines = new Set(
      nextLines
        .map((l) => {
          const p = l.portNumber ?? l.startNumber
          return p !== undefined ? `${l.processorIndex ?? 1}:${p}` : undefined
        })
        .filter((v): v is string => v !== undefined),
    )
    const mergedSummary = new Map<string, SmartChainSummary>()
    for (const item of smartSummary) {
      const itemKey = `${item.processorIndex ?? 1}:${item.portNumber}`
      if (activeKeysInLines.has(itemKey)) mergedSummary.set(itemKey, item)
    }
    for (const [keyStr, entry] of Object.entries(nextMap)) {
      mergedSummary.set(keyStr, entry.summary)
    }
    commitAdvDrawnLines(nextLines)
    setCustomPortMap(nextMap)
    setUnroutedPanels(0)
    setSmartSummary(
      [...mergedSummary.values()].sort(
        (a, b) => (a.processorIndex ?? 1) - (b.processorIndex ?? 1) || a.portNumber - b.portNumber,
      ),
    )
  }

  function runSmartTopology(
    presetId: TopologyPresetId,
    targetSelection: SelectionGrid,
    rigForRun: ResolvedRigUnit[],
    panelsCap: number,
    mode: TopologyRoutingMode,
    zoneMode: ProcessorZoneSplitMode = zoneSplitMode,
  ) {
    if (mode === 'custom-port') return
    if (rigForRun.length <= 1 && mode !== 'row-per-port') {
      const unit = rigForRun[0]
      const portPxCap = unit?.effectivePixelsPerPort ?? 0
      const { nextLines, nextCounter, chainsSummary } = buildTopologyLines({
        topologyId: presetId,
        selection: targetSelection,
        panelPxWidth: resolvedRef.cabPxW,
        panelPxHeight: resolvedRef.cabPxH,
        disabledPanels: resolvedRef.disabledPanels,
        mergedPanels: resolvedRef.mergedPanels,
        existingLines: advDrawnLines,
        lineCounter: advLineCounter,
        color: advDrawing.color,
        width: advDrawing.width,
        useSmartPortSplit: true,
        maxPixelsPerPort: portPxCap > 0 ? portPxCap : undefined,
        maxPanelsPerChain: panelsCap,
        balancePorts: mode === 'auto-port',
        fixedProcessorIndex: 1,
      })
      const taggedSummary = chainsSummary.map((item) => ({
        ...item,
        processorIndex: 1,
        processorName: unit?.name ?? 'Processor 1',
      }))
      const totalSelectedPx = taggedSummary.reduce((sum, item) => sum + item.pixels, 0)
      if (unit && unit.effectiveMaximumPixels > 0 && totalSelectedPx > unit.effectiveMaximumPixels) {
        setPortLimitWarning(
          `${unit.name} pixel load (${totalSelectedPx.toLocaleString()} px) exceeds its effective ${unit.effectiveMaximumPixels.toLocaleString()} px ceiling — click "+ Add Processor" to split across multiple processors.`,
        )
      } else {
        setPortLimitWarning(undefined)
      }
      commitAdvDrawnLines(nextLines)
      setAdvLineCounter(nextCounter)
      setCustomPortMap({})
      setSmartSummary(taggedSummary)
      setUnroutedPanels(0)
      setLastAppliedPreset({ presetId, selection: targetSelection })
      if (mode === 'auto-port' && taggedSummary.length > 0) {
        const peakPanels = Math.max(...taggedSummary.map((item) => item.panelCount))
        if (peakPanels > 0 && peakPanels !== pixelSettings.panelsPerChain) {
          onUpdateSettings({ panelsPerChain: peakPanels })
        }
      }
      return
    }

    const routed = routeAcrossProcessorRig({
      topologyId: presetId,
      selection: targetSelection,
      panelPxWidth: resolvedRef.cabPxW,
      panelPxHeight: resolvedRef.cabPxH,
      disabledPanels: resolvedRef.disabledPanels,
      mergedPanels: resolvedRef.mergedPanels,
      rig: rigForRun,
      balancePorts: mode !== 'panels-per-chain',
      panelsPerChain: panelsCap,
      lineColor: advDrawing.color,
      lineWidth: advDrawing.width,
      zoneSplitMode: rigForRun.length > 1 ? zoneMode : 'left-right',
      straightLinePerPort: mode === 'row-per-port' || (mode === 'auto-port' && zoneMode !== 'sequential'),
    })
    commitAdvDrawnLines(routed.lines)
    setAdvLineCounter(1)
    setCustomPortMap({})
    setSmartSummary(routed.chainsSummary)
    setUnroutedPanels(routed.unroutedPanels)
    setLastAppliedPreset({ presetId, selection: targetSelection })
    if (routed.unroutedPanels > 0) {
      setPortLimitWarning(
        rigForRun.length <= 1
          ? `${routed.unroutedPanels} ${routed.unroutedPanels === 1 ? 'panel' : 'panels'} (${routed.unroutedPixels.toLocaleString()} px) could not fit on ${rigForRun[0]?.name ?? 'Processor 1'} — click "+ Add Processor" or adjust Hz/bit depth.`
          : `${routed.unroutedPanels} ${routed.unroutedPanels === 1 ? 'panel' : 'panels'} (${routed.unroutedPixels.toLocaleString()} px) could not fit on the current ${rigForRun.length}-processor rig — add another processor or adjust Hz/bit depth.`,
      )
    } else {
      setPortLimitWarning(undefined)
    }
    if ((mode === 'auto-port' || mode === 'row-per-port') && routed.chainsSummary.length > 0) {
      const peakPanels = Math.max(...routed.chainsSummary.map((item) => item.panelCount))
      if (peakPanels > 0 && peakPanels !== pixelSettings.panelsPerChain) {
        onUpdateSettings({ panelsPerChain: peakPanels })
      }
    }
  }

  function applyAdvTopology(presetId: TopologyPresetId) {
    if (smartMode === 'custom-port' || (!advSelection && advSelectedPanels.length > 0)) {
      const currentKey = `${clampedTargetProcIndex}:${clampedTargetPort}`
      const keysToRoute = advSelectedPanels.length > 0
        ? advSelectedPanels
        : (customPortMap[currentKey]?.keys ?? [])
      const targetName = rigUnits.length > 1 ? `P${clampedTargetProcIndex}·Port ${clampedTargetPort}` : `Port ${clampedTargetPort}`
      if (keysToRoute.length === 0) {
        setPortLimitWarning(`Select cabinets on the wiring canvas first (click, Ctrl+click, or drag) to assign them to ${targetName}.`)
        return
      }
      runCustomPortRouting(
        clampedTargetProcIndex,
        clampedTargetPort,
        presetId,
        keysToRoute,
        targetPortBudgetPx,
        advDrawnLinesRef.current,
        customPortMap,
      )
      setAdvSelectedPanels([])
      setAdvSelection(null)
      return
    }

    const targetSelection = advSelection ?? {
      startRow: 0,
      startCol: 0,
      endRow: Math.max(0, resolvedRef.rows - 1),
      endCol: Math.max(0, resolvedRef.columns - 1),
    }
    runSmartTopology(
      presetId,
      targetSelection,
      rigUnits,
      pixelSettings.panelsPerChain,
      smartMode,
    )
    setAdvSelection(null)
    setAdvSelectedPanels([])
  }

  function handleClearTargetPort(portNum: number, procIndex = clampedTargetProcIndex) {
    const entryKey = `${procIndex}:${portNum}`
    const nextLines = advDrawnLines.filter(
      (line) => !(line.portNumber === portNum && (line.processorIndex ?? 1) === procIndex),
    )
    const nextMap = { ...customPortMap }
    delete nextMap[entryKey]
    commitAdvDrawnLines(nextLines)
    setCustomPortMap(nextMap)
    setSmartSummary((current) =>
      current.filter((item) => !(item.portNumber === portNum && (item.processorIndex ?? 1) === procIndex)),
    )
    setUnroutedPanels(0)
    setPortLimitWarning(undefined)
  }

  function buildUpdatedRigForEditedUnit(patch: Partial<ProcessorRigUnit>): { nextExtra: ProcessorRigUnit[]; nextResolvedRig: ResolvedRigUnit[] } {
    const updatedPrimary: ProcessorRigUnit = clampedActiveRigIndex === 1
      ? {
          id: 'proc-1',
          name: 'Processor 1',
          model: patch.model ?? processorPlan.model,
          maximumPixels: patch.maximumPixels ?? processorPlan.maximumPixels,
          maximumPixelsPerPort: patch.maximumPixelsPerPort ?? processorPlan.maximumPixelsPerPort,
          outputPorts: patch.outputPorts ?? pixelSettings.dataPorts,
          sparePorts: patch.sparePorts ?? pixelSettings.sparePorts,
          refreshRateHz: patch.refreshRateHz ?? refreshRateHz,
          bitDepth: patch.bitDepth ?? bitDepth,
        }
      : rigUnits[0]
    const nextExtra = clampedActiveRigIndex > 1
      ? extraRigUnits.map((unit, idx) => (idx === clampedActiveRigIndex - 2 ? { ...unit, ...patch } : unit))
      : extraRigUnits
    const rawUnits = mappingScope === 'multi-display' ? [updatedPrimary] : [updatedPrimary, ...nextExtra]
    return { nextExtra, nextResolvedRig: resolveRigUnits(rawUnits) }
  }

  function handleEditedUnitHardwareUpdated(nextResolvedRig: ResolvedRigUnit[], noteLabel: string) {
    const nextTargetUnit = nextResolvedRig[clampedTargetProcIndex - 1] ?? nextResolvedRig[0]
    if (smartMode === 'custom-port') {
      const nextProcRem = nextTargetUnit.effectiveMaximumPixels > 0
        ? Math.max(0, nextTargetUnit.effectiveMaximumPixels - targetProcOtherPortsPixels)
        : nextTargetUnit.effectivePixelsPerPort
      const nextBudget = nextTargetUnit.effectivePixelsPerPort > 0
        ? Math.min(nextTargetUnit.effectivePixelsPerPort, nextProcRem)
        : nextProcRem
      if (enforcePortLimit && nextBudget > 0 && portSelectionCapacity.totalPixels > nextBudget) {
        const fitted = fitSelectionToPortLimit({
          candidateKeys: advSelectedPanels,
          previousKeys: advSelectedPanels,
          columns: resolvedRef.columns,
          rows: resolvedRef.rows,
          panelPxWidth: resolvedRef.cabPxW,
          panelPxHeight: resolvedRef.cabPxH,
          disabledPanels: resolvedRef.disabledPanels,
          mergedPanels: resolvedRef.mergedPanels,
          maxPixelsPerPort: nextBudget,
        })
        setAdvSelectedPanels(fitted.acceptedKeys)
        setPortLimitWarning(`Port capacity changed to ${nextBudget.toLocaleString()} px ${noteLabel} — selection capped cleanly.`.replace('  ', ' '))
      } else {
        setPortLimitWarning(undefined)
      }
      return
    }
    if (!lastAppliedPreset) return
    runSmartTopology(
      lastAppliedPreset.presetId,
      lastAppliedPreset.selection,
      nextResolvedRig,
      pixelSettings.panelsPerChain,
      smartMode,
    )
  }

  function handleProcessorSelectChange(presetId: string) {
    const chosen = getProcessorProfile(presetId)
    if (clampedActiveRigIndex === 1) {
      onSelectProcessorPreset(presetId)
      if (!chosen) return
      const { nextResolvedRig } = buildUpdatedRigForEditedUnit({
        model: chosen.model,
        maximumPixels: chosen.maximumPixels,
        maximumPixelsPerPort: chosen.maximumPixelsPerPort,
        outputPorts: chosen.outputPorts,
        sparePorts: chosen.sparePortsRecommended,
      })
      handleEditedUnitHardwareUpdated(nextResolvedRig, '')
      return
    }
    const patch: Partial<ProcessorRigUnit> = chosen
      ? {
          model: chosen.model,
          maximumPixels: chosen.maximumPixels,
          maximumPixelsPerPort: chosen.maximumPixelsPerPort,
          outputPorts: chosen.outputPorts,
          sparePorts: chosen.sparePortsRecommended,
        }
      : { model: 'Custom processor' }
    const { nextExtra, nextResolvedRig } = buildUpdatedRigForEditedUnit(patch)
    setExtraRigUnits(nextExtra)
    handleEditedUnitHardwareUpdated(nextResolvedRig, '')
  }

  function handleRefreshRateChange(nextHz: number) {
    if (clampedActiveRigIndex === 1) {
      onUpdateSettings({ processorRefreshRateHz: nextHz })
    }
    const { nextExtra, nextResolvedRig } = buildUpdatedRigForEditedUnit({ refreshRateHz: nextHz })
    if (clampedActiveRigIndex > 1) setExtraRigUnits(nextExtra)
    handleEditedUnitHardwareUpdated(nextResolvedRig, `@ ${nextHz}Hz`)
  }

  function handleBitDepthChange(nextBit: ColorBitDepth) {
    if (clampedActiveRigIndex === 1) {
      onUpdateSettings({ processorBitDepth: nextBit })
    }
    const { nextExtra, nextResolvedRig } = buildUpdatedRigForEditedUnit({ bitDepth: nextBit })
    if (clampedActiveRigIndex > 1) setExtraRigUnits(nextExtra)
    handleEditedUnitHardwareUpdated(nextResolvedRig, `@ ${nextBit}-bit`)
  }

  function handleEditedUnitPortsChange(patch: { outputPorts?: number; sparePorts?: number }) {
    if (clampedActiveRigIndex === 1) {
      onUpdateSettings({
        ...(patch.outputPorts !== undefined ? { dataPorts: patch.outputPorts } : {}),
        ...(patch.sparePorts !== undefined ? { sparePorts: patch.sparePorts } : {}),
      })
      onUpdateProcessor(patch)
    }
    const { nextExtra, nextResolvedRig } = buildUpdatedRigForEditedUnit(patch)
    if (clampedActiveRigIndex > 1) setExtraRigUnits(nextExtra)
    handleEditedUnitHardwareUpdated(nextResolvedRig, '')
  }

  function handleAddProcessorUnit() {
    if (mappingScope === 'multi-display') return
    const seedProfile = findProcessorProfileByModel(editedRigUnit.model) ?? getProcessorProfile(DEFAULT_PROCESSOR_ID)
    const nextIdx = rigUnits.length + 1
    const newUnit = seedProfile
      ? buildProcessorUnitFromProfile(nextIdx, seedProfile, editedRigUnit.refreshRateHz, editedRigUnit.bitDepth)
      : {
          id: `proc-${nextIdx}-${Date.now()}`,
          name: `Processor ${nextIdx}`,
          model: editedRigUnit.model,
          maximumPixels: editedRigUnit.maximumPixels,
          maximumPixelsPerPort: editedRigUnit.maximumPixelsPerPort,
          outputPorts: editedRigUnit.outputPorts,
          sparePorts: editedRigUnit.sparePorts,
          refreshRateHz: editedRigUnit.refreshRateHz,
          bitDepth: editedRigUnit.bitDepth,
        }
    const nextExtra = [...extraRigUnits, newUnit]
    setExtraRigUnits(nextExtra)
    setActiveRigIndex(nextIdx)
    setTargetProcessorIndex(nextIdx)
    setPortLimitWarning(undefined)
    if (lastAppliedPreset && smartMode !== 'custom-port') {
      const nextResolved = resolveRigUnits([rigUnits[0], ...nextExtra])
      runSmartTopology(
        lastAppliedPreset.presetId,
        lastAppliedPreset.selection,
        nextResolved,
        pixelSettings.panelsPerChain,
        smartMode,
      )
    }
  }

  function handleRemoveProcessorUnit(procIndex: number) {
    if (procIndex <= 1) return
    const nextExtra = extraRigUnits
      .filter((_, idx) => idx !== procIndex - 2)
      .map((unit, idx) => ({ ...unit, name: `Processor ${idx + 2}` }))
    setExtraRigUnits(nextExtra)
    const nextCount = 1 + nextExtra.length
    if (activeRigIndex > nextCount) setActiveRigIndex(nextCount)
    if (targetProcessorIndex > nextCount) setTargetProcessorIndex(nextCount)
    resetCanvasRouting()
  }

  function handleMappingScopeChange(nextScope: 'single-screen' | 'multi-display') {
    setMappingScope(nextScope)
    if (nextScope === 'multi-display') {
      setActiveRigIndex(1)
      setTargetProcessorIndex(1)
      if (selectedDisplayKeys.length < 2 && sentPixelMaps.length > 0) {
        setSelectedDisplayKeys((current) => {
          const next = new Set(current)
          if (next.size === 0) next.add('active')
          for (const item of sentPixelMaps) {
            if (next.size >= 2) break
            next.add(item.id)
          }
          return [...next]
        })
      }
    }
    resetCanvasRouting()
  }

  function handleToggleDisplayKey(key: string) {
    setSelectedDisplayKeys((current) => {
      const exists = current.includes(key)
      if (exists && current.length <= 1) return current
      return exists ? current.filter((k) => k !== key) : [...current, key]
    })
    resetCanvasRouting()
  }

  function handleSelectDisplayRegion(region: DisplayRegionInfo) {
    if (advDrawing.drawMode) {
      setAdvDrawing((current) => ({ ...current, drawMode: false }))
    }
    const disabledSet = new Set(resolvedRef.disabledPanels)
    if (smartMode === 'custom-port') {
      const keys: string[] = []
      for (let r = 0; r < region.rows; r += 1) {
        for (let c = region.startCol; c <= region.endCol; c += 1) {
          const k = `${c},${r}`
          if (!disabledSet.has(k)) keys.push(k)
        }
      }
      handleAdvSelectedPanelsChange(keys)
      return
    }
    setAdvSelection({
      startCol: region.startCol,
      endCol: region.endCol,
      startRow: 0,
      endRow: Math.max(0, region.rows - 1),
    })
  }

  function handleSmartModeChange(nextMode: TopologyRoutingMode) {
    onUpdateSettings({ smartTopologyMode: nextMode })
    setPortLimitWarning(undefined)
    if (nextMode === 'custom-port') {
      if (advDrawing.drawMode) setAdvDrawing((current) => ({ ...current, drawMode: false }))
      return
    }
    if (!lastAppliedPreset) return
    runSmartTopology(
      lastAppliedPreset.presetId,
      lastAppliedPreset.selection,
      rigUnits,
      pixelSettings.panelsPerChain,
      nextMode,
      zoneSplitMode,
    )
  }

  function handleZoneSplitModeChange(nextZoneMode: ProcessorZoneSplitMode) {
    onUpdateSettings({ processorZoneSplitMode: nextZoneMode })
    setPortLimitWarning(undefined)
    if (!lastAppliedPreset || smartMode === 'custom-port') return
    runSmartTopology(
      lastAppliedPreset.presetId,
      lastAppliedPreset.selection,
      rigUnits,
      pixelSettings.panelsPerChain,
      smartMode,
      nextZoneMode,
    )
  }

  function buildLiveEngineeringSummary(): WiringEngineeringSnapshot {
    const matchedProc = findProcessorProfileByModel(editedRigUnit.model)
    const multiRigTotalMaxPx = rigUnits.reduce((sum, u) => sum + u.effectiveMaximumPixels, 0)
    const multiRigActivePorts = rigUnits.reduce((sum, u) => sum + u.activePorts, 0)
    const effectiveUtilizationPct =
      (rigUnits.length > 1 || mappingScope === 'multi-display') && multiRigTotalMaxPx > 0
        ? Number(((resolvedCanvasPixels / multiRigTotalMaxPx) * 100).toFixed(1))
        : processorLoad.status === 'planning'
          ? Number((processorLoad.utilization * 100).toFixed(1))
          : 0

    return {
      confidence: processorPlan.confidence,
      processorModel: editedRigUnit.model,
      refreshRateHz: editedRigUnit.refreshRateHz,
      bitDepth: editedRigUnit.bitDepth,
      effectiveMaximumPixels: editedRigUnit.effectiveMaximumPixels,
      effectivePixelsPerPort: editedRigUnit.effectivePixelsPerPort,
      ...(rigUnits.length > 1
        ? {
            rigUnitCount: rigUnits.length,
            rigCombinedMaxPixels: multiRigTotalMaxPx,
            rigCombinedActivePorts: multiRigActivePorts,
          }
        : {}),
      portSummary: matchedProc?.portSummary,
      canvasCapacity: matchedProc?.canvasCapacity,
      minInputPx:
        matchedProc?.minWidthPx && matchedProc?.minHeightPx
          ? `${matchedProc.minWidthPx}×${matchedProc.minHeightPx} px`
          : undefined,
      maximumPixels: editedRigUnit.maximumPixels,
      maximumPixelsPerPort: editedRigUnit.maximumPixelsPerPort,
      outputPorts: editedRigUnit.outputPorts,
      sparePorts: editedRigUnit.sparePorts,
      pixelLoad:
        rigUnits.length > 1 || mappingScope === 'multi-display'
          ? resolvedCanvasPixels
          : processorLoad.totalPixels,
      utilizationPct: effectiveUtilizationPct,
      portsRequired: processorLoad.portsRequired,
      activePorts:
        rigUnits.length > 1 ? multiRigActivePorts : processorLoad.portsAvailable,
      processorNotices: processorLoad.notices ? [...processorLoad.notices] : [],
      processorWarnings: [...processorLoad.warnings],
      processorNote:
        'Planning check only · confirm processor model, receiving cards, scan mode, bit depth, and manufacturer limits.',

      portPlanStatus: portAssignment.status,
      requiredChains: engineering.chainsRequired,
      availableActivePorts:
        rigUnits.length > 1 ? multiRigActivePorts : engineering.availableActivePorts,
      portAssignments: portAssignment.assignments.map((a) => ({ chain: a.chain, port: a.port })),
      portSparePorts: [...portAssignment.sparePorts],
      portPlanWarnings: [...portAssignment.warnings],
      signalWarnings:
        portAssignment.status !== 'blocked'
          ? [...engineering.warnings, ...portAssignment.warnings]
          : [],
      ...(smartSummary.length > 0
        ? {
            routedPortSummary: smartSummary.map((entry) => ({
              processorIndex: entry.processorIndex,
              portNumber: entry.portNumber,
              panelCount: entry.panelCount,
              pixels: entry.pixels,
            })),
          }
        : {}),

      dataCables: cablePlan.dataCableCount,
      powerCables: cablePlan.powerCableCount,
      dataLengthM: Number(cablePlan.totalDataLengthM.toFixed(1)),
      powerLengthM: Number(cablePlan.powerLengthM.toFixed(1)),
      cableNote:
        'Planning estimate · confirm physical routing and manufacturer cable limits before installation.',

      powerBasisLabel: formatPowerBasisLabel(pixelSettings.powerBasis),
      powerMaxW: pixelSettings.powerMaximum,
      circuitAmps: pixelSettings.circuitAmps ?? 32,
      circuitUtilizationPct: Math.round((pixelSettings.circuitUtilizationLimit ?? 0.8) * 100),
      powerStatus: powerLoad.status,
      powerMaximumW: powerLoad.maximumWatts,
      powerTypicalW: powerLoad.typicalWatts ?? null,
      powerPlannedMaxW: powerLoad.plannedMaximumWatts,
      powerCurrentA: powerLoad.maximumCurrentA,
      powerWarnings: [...powerLoad.warnings],
      powerNote:
        'Planning estimate · electrical design requires verified product data and qualified review.',

      ...(circuitPlan
        ? {
            circuitEstimate: {
              circuitsRequired: circuitPlan.circuitsRequired,
              currentPerCircuitA: Number(circuitPlan.currentPerCircuitA.toFixed(1)),
              basisLabel: `${pixelSettings.circuitAmps ?? 32} A @ ${Math.round((pixelSettings.circuitUtilizationLimit ?? 0.8) * 100)}%`,
              note:
                circuitPlan.warnings.join(' ') ||
                'Distribute load evenly; verify phase balance, protective devices, cable sizing, and local code with a qualified electrician.',
            },
          }
        : {}),

      supportStatus: supportLoad.status,
      displayWeightKg: Number(supportLoad.displayWeightKg.toFixed(1)),
      designWeightKg: Number(supportLoad.designWeightKg.toFixed(1)),
      supportWarnings: [...supportLoad.warnings],
      supportNote:
        'Planning estimate · not structural approval; verify with a qualified engineer.',
    }
  }

  function buildWiringPayload(base: SentPixelMapPayload): SentPixelMapPayload {
    return {
      ...base,
      label: base.label || `${resolvedRef.label} Wiring`,
      widthM: resolvedRef.widthM,
      heightM: resolvedRef.heightM,
      cabinetWidthM: resolvedRef.cabWidthM,
      cabinetHeightM: resolvedRef.cabHeightM,
      cabinetPixelWidth: resolvedRef.cabPxW,
      cabinetPixelHeight: resolvedRef.cabPxH,
      unit: resolvedRef.unit,
      snapshot: {
        screen: structuredClone(resolvedRef.screen),
        unit: resolvedRef.unit,
        appearance: structuredClone(resolvedRef.appearance),
        customTextSynced: activeRef.customTextSynced,
        drawnLines: structuredClone(advDrawnLines),
        lineCounter: advLineCounter,
        advDrawing: structuredClone(advDrawing),
        engineeringSummary: buildLiveEngineeringSummary(),
        settings: structuredClone({
          ...pixelSettings,
          disabledPanels: [...resolvedRef.disabledPanels],
          mergedPanels: resolvedRef.mergedPanels.length > 0 ? [...resolvedRef.mergedPanels] : undefined,
        }),
      },
    }
  }

  function handleSaveWiringToList(base: SentPixelMapPayload) {
    const wiringEntry = buildWiringPayload({
      ...base,
      id: 'adv-' + Date.now(),
      label: `${resolvedRef.label} (Wiring)`,
    })
    setActiveWiringId(wiringEntry.id)
    onAdvancedScreensChange([wiringEntry, ...advancedScreens])
  }

  function handleLoadWiringItem(item: SentPixelMapPayload) {
    const snap = item.snapshot
    setActiveWiringId(item.id)
    setLoadedWiringRef(item)
    setReferenceChoice('loaded')
    setAdvDrawnLines(snap?.drawnLines ? structuredClone(snap.drawnLines) : [])
    setAdvLineCounter(snap?.lineCounter ?? 1)
    if (snap?.advDrawing) setAdvDrawing(structuredClone(snap.advDrawing))
    resetCanvasRouting()
    if (snap?.settings) {
      onUpdateSettings({
        pattern: snap.settings.pattern,
        panelsPerChain: snap.settings.panelsPerChain,
        dataPorts: snap.settings.dataPorts,
        sparePorts: snap.settings.sparePorts,
        processorRefreshRateHz: snap.settings.processorRefreshRateHz,
        processorBitDepth: snap.settings.processorBitDepth,
        smartTopologyMode: snap.settings.smartTopologyMode,
        processorZoneSplitMode: snap.settings.processorZoneSplitMode,
        powerBasis: snap.settings.powerBasis,
        powerMaximum: snap.settings.powerMaximum,
        circuitAmps: snap.settings.circuitAmps,
        circuitUtilizationLimit: snap.settings.circuitUtilizationLimit,
      })
    }
  }

  function handleSaveExistingWiringItem(itemId: string) {
    const captured = advCaptureRef.current?.()
    if (!captured) return
    const existing = advancedScreens.find((entry) => entry.id === itemId)
    const updated = buildWiringPayload({
      ...captured,
      id: itemId,
      label: existing?.label || captured.label,
      createdAt: existing?.createdAt ?? Date.now(),
    })
    setActiveWiringId(itemId)
    onAdvancedScreensChange(advancedScreens.map((entry) => (entry.id === itemId ? updated : entry)))
  }

  const rigTotalEffectiveMaxPx = rigUnits.reduce((sum, u) => sum + u.effectiveMaximumPixels, 0)
  const rigTotalActivePorts = rigUnits.reduce((sum, u) => sum + u.activePorts, 0)
  const resolvedCanvasPixels = useMemo(() => {
    if (mappingScope === 'multi-display' && resolvedRef.regions.length > 0) {
      return resolvedRef.regions.reduce((sum, r) => sum + r.pixels, 0)
    }
    const disabledSet = new Set(resolvedRef.disabledPanels)
    let activePanels = 0
    for (let r = 0; r < resolvedRef.rows; r += 1) {
      for (let c = 0; c < resolvedRef.columns; c += 1) {
        if (!disabledSet.has(`${c},${r}`)) activePanels += 1
      }
    }
    return activePanels * resolvedRef.cabPxW * resolvedRef.cabPxH
  }, [mappingScope, resolvedRef])

  return (
    <details className="pixel-map-advanced">
      <summary>Advanced options · Topology, ports, processor, power, cables &amp; load</summary>
      <div className="pixel-map-advanced-body">
        <div className="adv-kpi-strip" aria-label="Live advanced engineering summary">
          <div className="adv-kpi-pills">
            <span className="adv-kpi-chip">Processor <strong>{rigUnits.length > 1 ? `${rigUnits.length}× processors` : editedRigUnit.model}</strong></span>
            {mappingScope === 'multi-display' && (
              <span className="adv-kpi-chip">Displays <strong>{resolvedRef.regions.length} on 1 proc</strong></span>
            )}
            <span className="adv-kpi-chip">Signal <strong>{editedRigUnit.refreshRateHz} Hz · {editedRigUnit.bitDepth}-bit</strong></span>
            <span className="adv-kpi-chip">
              Load{' '}
              <strong>
                {(rigUnits.length > 1 || mappingScope === 'multi-display') && rigTotalEffectiveMaxPx > 0
                  ? `${((resolvedCanvasPixels / rigTotalEffectiveMaxPx) * 100).toFixed(1)}%`
                  : processorLoad.status === 'planning'
                    ? `${(processorLoad.utilization * 100).toFixed(1)}%`
                    : 'Check'}
              </strong>
            </span>
            <span className="adv-kpi-chip">Ports <strong>{engineering.chainsRequired} / {rigTotalActivePorts}</strong></span>
            <span className="adv-kpi-chip">Power <strong>{powerLoad.status === 'planning' ? `${powerLoad.maximumCurrentA?.toFixed(1)} A` : '—'}</strong></span>
            <span className="adv-kpi-chip">Weight <strong>{supportLoad.status === 'planning' ? `${supportLoad.displayWeightKg.toFixed(0)} kg` : '—'}</strong></span>
          </div>
          <nav className="adv-section-jumps" aria-label="Jump to advanced section">
            <a href="#adv-sec-wiring">Wiring</a>
            <a href="#adv-sec-signal">Signal &amp; Ports</a>
            <a href="#adv-sec-power">Power &amp; Load</a>
            <a href="#adv-sec-saved">Saved ({advancedScreens.length})</a>
          </nav>
        </div>

        <section id="adv-sec-wiring" className="adv-block" aria-label="Wiring diagram plotting copy">
          <div className="adv-block-header">
            <div>
              <p className="app-kicker">1 · Wiring diagram copy</p>
              <h3>Cable &amp; topology plotting canvas</h3>
            </div>
            <div className="adv-header-selectors">
              <label className="adv-ref-picker">
                <span>Mapping architecture</span>
                <select
                  aria-label="Mapping architecture"
                  value={mappingScope}
                  onChange={(event) => handleMappingScopeChange(event.target.value as 'single-screen' | 'multi-display')}
                >
                  <option value="single-screen">Single Screen (1 or Multiple Processors)</option>
                  <option value="multi-display">Same Processor (Multiple Displays)</option>
                </select>
              </label>
              {mappingScope === 'single-screen' && (
                <label className="adv-ref-picker">
                  <span>Reference screen</span>
                  <select
                    aria-label="Reference screen for wiring diagram"
                    value={referenceChoice}
                    onChange={(event) => {
                      const val = event.target.value
                      setReferenceChoice(val)
                      if (val !== 'loaded') setLoadedWiringRef(undefined)
                      resetCanvasRouting()
                    }}
                  >
                    <option value="active">Active screen — {activeRef.screen.name} ({activeRef.screen.cabinetColumns}×{activeRef.screen.cabinetRows})</option>
                    {loadedWiringRef && referenceChoice === 'loaded' && (
                      <option value="loaded">Loaded wiring — {loadedWiringRef.label}</option>
                    )}
                    {sentPixelMaps.map((item) => (
                      <option key={item.id} value={item.id}>Saved: {item.label} ({item.columns}×{item.rows} · {item.widthPx}×{item.heightPx}px)</option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          </div>

          {mappingScope === 'multi-display' ? (
            <div className="adv-multi-display-box" aria-label="Multiple displays on same processor">
              <div className="adv-multi-display-head">
                <strong>Displays mapped onto shared Processor 1</strong>
                <span>Select 2+ screens to place onto one processor canvas (spacer column isolates displays; click a display chip below to select its cabinets).</span>
              </div>
              <div className="adv-multi-display-checks">
                <label>
                  <input
                    type="checkbox"
                    aria-label={`Include display ${activeRef.screen.name}`}
                    checked={selectedDisplayKeys.includes('active')}
                    onChange={() => handleToggleDisplayKey('active')}
                  />
                  <span>Active: {activeRef.screen.name} ({activeRef.screen.cabinetColumns}×{activeRef.screen.cabinetRows} · {(activeRef.screen.cabinetColumns * (activeRef.screen.cabinetPixelWidth ?? 128))}×{(activeRef.screen.cabinetRows * (activeRef.screen.cabinetPixelHeight ?? 128))} px)</span>
                </label>
                {sentPixelMaps.map((item) => (
                  <label key={item.id}>
                    <input
                      type="checkbox"
                      aria-label={`Include display ${item.label}`}
                      checked={selectedDisplayKeys.includes(item.id)}
                      onChange={() => handleToggleDisplayKey(item.id)}
                    />
                    <span>{item.label} ({item.columns}×{item.rows} · {item.widthPx}×{item.heightPx} px)</span>
                  </label>
                ))}
              </div>
              {sentPixelMaps.length === 0 && (
                <p className="style-hint">Send a second display to Canvas from PixelMap above so you can map multiple screens onto this processor.</p>
              )}
              {resolvedRef.regions.length > 0 && (
                <div className="adv-region-pills" aria-label="Display regions on shared processor">
                  {resolvedRef.regions.map((region, idx) => (
                    <button
                      key={`${region.label}-${idx}`}
                      type="button"
                      className="adv-region-pill"
                      onClick={() => handleSelectDisplayRegion(region)}
                      title="Click to select this display on the shared canvas"
                    >
                      <strong>{region.label}</strong>
                      <span>{region.activePanels} panels · {region.pixels.toLocaleString()} px</span>
                    </button>
                  ))}
                </div>
              )}
              {resolvedRef.mixedResolutionWarning && (
                <p className="calculation-note">{resolvedRef.mixedResolutionWarning}</p>
              )}
            </div>
          ) : (
            <div className="adv-proc-rig-bar" aria-label="Processor rig units">
              {rigUnits.map((unit) => (
                <div
                  key={unit.id}
                  className={`adv-rig-chip ${unit.index === clampedActiveRigIndex ? 'is-active' : ''}`}
                >
                  <button
                    type="button"
                    className="adv-rig-select"
                    onClick={() => {
                      setActiveRigIndex(unit.index)
                      setTargetProcessorIndex(unit.index)
                    }}
                  >
                    <strong>P{unit.index}</strong> · {unit.model} ({(unit.effectiveMaximumPixels / 1_000_000).toFixed(1)}M px · {unit.activePorts}p @ {unit.refreshRateHz}Hz)
                  </button>
                  {unit.index > 1 && (
                    <button
                      type="button"
                      className="adv-rig-remove"
                      aria-label={`Remove ${unit.name}`}
                      onClick={() => handleRemoveProcessorUnit(unit.index)}
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
              <button type="button" className="sent-btn-secondary" onClick={handleAddProcessorUnit}>
                + Add Processor
              </button>
              {rigUnits.length > 1 && (
                <span className="adv-rig-total">
                  Rig total: <strong>{rigTotalEffectiveMaxPx.toLocaleString()} px</strong> · <strong>{rigTotalActivePorts}</strong> active ports
                </span>
              )}
            </div>
          )}

          {(() => {
            const matchedProc = findProcessorProfileByModel(editedRigUnit.model)
            const panelPx = Math.max(1, resolvedRef.cabPxW * resolvedRef.cabPxH)
            const effTotal = editedRigUnit.effectiveMaximumPixels
            const effPort = editedRigUnit.effectivePixelsPerPort
            const maxPanelsPerPort = effPort > 0 ? Math.floor(effPort / panelPx) : 0
            return (
              <div className="adv-processor-selector adv-processor-bar">
                <label className="adv-proc-model-field">
                  {rigUnits.length > 1 ? `Processor ${editedRigUnit.index} model` : 'Processor model'}
                  <select
                    aria-label="Processor model"
                    value={matchedProc?.id ?? 'custom'}
                    onChange={(event) => handleProcessorSelectChange(event.target.value)}
                  >
                    {ledProcessorProfiles.map((proc) => (
                      <option key={proc.id} value={proc.id}>
                        {proc.model} ({(proc.maximumPixels / 1_000_000).toFixed(1)}M px · {proc.outputPorts}p)
                      </option>
                    ))}
                    <option value="custom">Custom processor</option>
                  </select>
                </label>
                {!matchedProc && (
                  <label>
                    Custom model name
                    <input
                      aria-label="Custom processor model"
                      value={editedRigUnit.model}
                      onChange={(event) => {
                        if (clampedActiveRigIndex === 1) {
                          onUpdateProcessor({ model: event.target.value })
                        } else {
                          const nextVal = event.target.value
                          setExtraRigUnits((current) =>
                            current.map((unit, idx) => (idx === clampedActiveRigIndex - 2 ? { ...unit, model: nextVal } : unit)),
                          )
                        }
                      }}
                    />
                  </label>
                )}
                <label>
                  Refresh rate
                  <select
                    aria-label="Refresh rate (Hz)"
                    value={editedRigUnit.refreshRateHz}
                    onChange={(event) => handleRefreshRateChange(Number(event.target.value))}
                  >
                    {REFRESH_RATE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Bit depth
                  <select
                    aria-label="Color bit depth"
                    value={editedRigUnit.bitDepth}
                    onChange={(event) => handleBitDepthChange(Number(event.target.value) as ColorBitDepth)}
                  >
                    {BIT_DEPTH_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </label>
                <div className="adv-processor-quick-meta">
                  <span>{rigUnits.length > 1 ? `P${editedRigUnit.index} eff. total: ` : 'Effective total: '}<strong>{effTotal ? effTotal.toLocaleString() + ' px' : 'Not set'}</strong></span>
                  <span>Port @ {editedRigUnit.refreshRateHz}Hz/{editedRigUnit.bitDepth}b: <strong>{effPort ? effPort.toLocaleString() + ' px' : 'Not set'}</strong>{maxPanelsPerPort > 0 ? ` (~${maxPanelsPerPort} panels/port)` : ''}</span>
                  {matchedProc && <span>Raster max: <strong>{matchedProc.maxWidthPx.toLocaleString()}×{matchedProc.maxHeightPx.toLocaleString()}</strong></span>}
                </div>
              </div>
            )
          })()}

          <div className="adv-wiring-workspace">
            <div className="adv-wiring-controls">
              <div className="pixel-map-toolbar" aria-label="Topology and advanced settings">
                <label>Pattern<select value={pixelSettings.pattern} onChange={(event) => onUpdateSettings({ pattern: event.target.value as PixelMapPattern })}><option value="row-major">Row-major</option><option value="serpentine-row">Serpentine rows</option></select></label>
                <label>Panels / chain<input type="number" min="1" value={pixelSettings.panelsPerChain} onChange={(event) => onUpdateSettings({ panelsPerChain: Number(event.target.value) })} /></label>
              </div>

              <PixelMapTopologyTools
                drawing={advDrawing}
                onDrawingChange={setAdvDrawing}
                canUndo={advDrawnLines.length > 0}
                onUndo={handleUndoManualLine}
                onClearDrawing={() => resetCanvasRouting()}
                onApplyTopology={applyAdvTopology}
                smartMode={smartMode}
                onSmartModeChange={handleSmartModeChange}
                zoneSplitMode={zoneSplitMode}
                onZoneSplitModeChange={handleZoneSplitModeChange}
                smartSummary={smartSummary}
                maxPixelsPerPort={targetRigUnit.effectivePixelsPerPort}
                availablePorts={availableActivePorts}
                targetPort={clampedTargetPort}
                onTargetPortChange={(nextPort) => {
                  setTargetPort(nextPort)
                  setPortLimitWarning(undefined)
                }}
                rigUnits={rigUnits}
                targetProcessorIndex={clampedTargetProcIndex}
                onTargetProcessorChange={(nextProc) => {
                  setTargetProcessorIndex(nextProc)
                  setActiveRigIndex(nextProc)
                  setPortLimitWarning(undefined)
                }}
                targetProcOtherPortsPixels={targetProcOtherPortsPixels}
                enforcePortLimit={enforcePortLimit}
                onEnforcePortLimitChange={(nextEnforce) => {
                  setEnforcePortLimit(nextEnforce)
                  setPortLimitWarning(undefined)
                }}
                portSelectionCapacity={portSelectionCapacity}
                previewCapacity={previewCapacity}
                portLimitWarning={portLimitWarning}
                onClearTargetPort={handleClearTargetPort}
                onClearSelection={() => {
                  setAdvSelectedPanels([])
                  setAdvSelection(null)
                  setPortLimitWarning(undefined)
                }}
                unroutedPanels={unroutedPanels}
              />
            </div>

            <div className="adv-wiring-stage">
              <PixelMapCanvas
                columns={resolvedRef.columns}
                rows={resolvedRef.rows}
                panelPixelWidth={resolvedRef.cabPxW}
                panelPixelHeight={resolvedRef.cabPxH}
                pattern={pixelSettings.pattern}
                disabledPanels={resolvedRef.disabledPanels}
                onTogglePanel={() => undefined}
                appearance={resolvedRef.appearance}
                specLines={resolvedRef.specLines}
                canvasInfoText={
                  mappingScope === 'multi-display'
                    ? `Shared Processor: ${resolvedRef.label} · ${resolvedRef.regions.length} displays · ${resolvedCanvasPixels.toLocaleString()} active px`
                    : `Wiring copy of ${resolvedRef.label} · ${resolvedRef.columns}×${resolvedRef.rows} panels · ${resolvedRef.columns * resolvedRef.cabPxW}×${resolvedRef.rows * resolvedRef.cabPxH} px`
                }
                exportName={`${resolvedRef.label}-wiring`}
                lines={advDrawnLines}
                onAddLines={handleAddManualLines}
                onPreviewLinesChange={setPreviewDrawnLines}
                onCanvasClickCell={handleCanvasClickCell}
                onArrowStep={handleArrowStep}
                onStepBack={handleStepBack}
                activeCursor={advDrawing.drawMode && activePortHead
                  ? {
                      col: activePortHead.col,
                      row: activePortHead.row,
                      color: advDrawing.autoPortColor !== false
                        ? getPortColor(clampedTargetPort, clampedTargetProcIndex)
                        : advDrawing.color,
                    }
                  : null}
                previewHasConflict={Boolean(previewConflict)}
                drawing={{
                  ...advDrawing,
                  color: advDrawing.autoPortColor !== false
                    ? getPortColor(clampedTargetPort, clampedTargetProcIndex)
                    : advDrawing.color,
                }}
                selection={advSelection}
                onSelectionChange={(box) => setAdvSelection(smartMode === 'custom-port' ? null : box)}
                selectedPanels={advSelectedPanels}
                onSelectedPanelsChange={handleAdvSelectedPanelsChange}
                mergedPanels={resolvedRef.mergedPanels}
                cabinetWidthM={resolvedRef.cabWidthM}
                cabinetHeightM={resolvedRef.cabHeightM}
                unit={resolvedRef.unit}
                hideTileActions
                customSelectionBanner={(() => {
                  const portPrefix = rigUnits.length > 1 ? `P${clampedTargetProcIndex}·Port ${clampedTargetPort}` : `Port ${clampedTargetPort}`
                  const portCap = targetRigUnit.effectivePixelsPerPort
                  const activeWarning = previewConflict ?? portLimitWarning
                  if (previewCapacity && previewCapacity.panelCount > 0) {
                    return (
                      <div className="canvas-port-hud" role="status" aria-label="Live port selection meter" aria-live="polite">
                        <span>
                          <strong>{portPrefix}</strong> · {previewCapacity.panelCount} traced ·{' '}
                          <strong>{previewCapacity.totalPixels.toLocaleString()}</strong> / {portCap.toLocaleString()} px ({previewCapacity.utilizationPct}%)
                          {' '}— {previewCapacity.remainingPixels >= 0
                            ? `${previewCapacity.remainingPixels.toLocaleString()} px free (~${previewCapacity.estimatedPanelsRemaining} panels)`
                            : `Exceeds by ${Math.abs(previewCapacity.remainingPixels).toLocaleString()} px`}
                        </span>
                        {activeWarning && <strong className="canvas-port-hud-warn">{activeWarning}</strong>}
                      </div>
                    )
                  }
                  if (smartMode === 'custom-port' || advSelectedPanels.length > 0) {
                    return (
                      <div className="canvas-port-hud" role="status" aria-label="Live port selection meter" aria-live="polite">
                        <span>
                          <strong>{portPrefix}</strong> · {portSelectionCapacity.panelCount} selected ·{' '}
                          <strong>{portSelectionCapacity.totalPixels.toLocaleString()}</strong> / {portCap.toLocaleString()} px ({portSelectionCapacity.utilizationPct}%)
                          {' '}— {portSelectionCapacity.remainingPixels >= 0
                            ? `${portSelectionCapacity.remainingPixels.toLocaleString()} px free (~${portSelectionCapacity.estimatedPanelsRemaining} panels)`
                            : `Exceeds by ${Math.abs(portSelectionCapacity.remainingPixels).toLocaleString()} px`}
                        </span>
                        {activeWarning && <strong className="canvas-port-hud-warn">{activeWarning}</strong>}
                      </div>
                    )
                  }
                  if (advDrawing.drawMode) {
                    const existingEntry = smartSummary.find(
                      (item) => (item.processorIndex ?? 1) === clampedTargetProcIndex && item.portNumber === clampedTargetPort,
                    )
                    const usedPx = existingEntry?.pixels ?? 0
                    const usedPanels = existingEntry?.panelCount ?? 0
                    const utilPct = portCap > 0 ? Math.round((usedPx / portCap) * 100) : 0
                    const freePx = Math.max(0, portCap - usedPx)
                    const estFreePanels = portSelectionCapacity.singlePanelPixels > 0 ? Math.floor(freePx / portSelectionCapacity.singlePanelPixels) : 0
                    return (
                      <div className="canvas-port-hud" role="status" aria-label="Live port selection meter" aria-live="polite">
                        <span>
                          <strong>{portPrefix}</strong> · {usedPanels} routed ·{' '}
                          <strong>{usedPx.toLocaleString()}</strong> / {portCap.toLocaleString()} px ({utilPct}%)
                          {' '}— {freePx.toLocaleString()} px free (~{estFreePanels} panels)
                        </span>
                        {activeWarning && <strong className="canvas-port-hud-warn">{activeWarning}</strong>}
                      </div>
                    )
                  }
                  return undefined
                })()}
                actionLabel="Save Wiring Copy"
                statusSavedText="Saved to Wiring List"
                sectionAriaLabel="Advanced wiring diagram canvas"
                canvasAriaLabel="Wiring diagram copy; draw cable lines or drag to select panels for topology"
                captureRef={advCaptureRef}
                onSendToCanvas={handleSaveWiringToList}
              />
            </div>
          </div>
        </section>

        <section id="adv-sec-signal" className="adv-block" aria-label="Ports, processor and cabling plan">
          <div className="adv-block-header">
            <div>
              <p className="app-kicker">2 · Signal &amp; processor plan</p>
              <h3>Ports, capacity &amp; cabling</h3>
            </div>
          </div>
          <div className="pixel-map-plans-grid adv-signal-grid">
            <div className="processor-plan">
              <div className="adv-card-title-row">
                <p className="app-kicker">Processor capacity check</p>
                <span className={`adv-confidence-pill is-${processorPlan.confidence}`}>Confidence: {processorPlan.confidence}</span>
              </div>
              <p className="adv-proc-spec-line">
                Active{rigUnits.length > 1 ? ` (P${editedRigUnit.index})` : ''}: <strong>{editedRigUnit.model}</strong> · {editedRigUnit.refreshRateHz} Hz / {editedRigUnit.bitDepth}-bit (Eff. {editedRigUnit.effectivePixelsPerPort.toLocaleString()} px/port)
              </p>
              {rigUnits.length > 1 && (
                <p className="adv-proc-spec-line">
                  Multi-processor rig ({rigUnits.length} controllers): Combined capacity <strong>{rigTotalEffectiveMaxPx.toLocaleString()} px</strong> across <strong>{rigTotalActivePorts} active ports</strong>.
                </p>
              )}
              {(() => {
                const matchedProc = findProcessorProfileByModel(editedRigUnit.model)
                if (!matchedProc) return null
                return (
                  <p className="style-hint">
                    {matchedProc.portSummary} · Canvas: {matchedProc.canvasCapacity}
                    {matchedProc.minWidthPx && matchedProc.minHeightPx ? ` · Min input: ${matchedProc.minWidthPx}×${matchedProc.minHeightPx} px` : ''}
                  </p>
                )
              })()}
              <div className="processor-inputs">
                <label>Total pixel capacity<input type="number" min="1" value={editedRigUnit.maximumPixels} onChange={(event) => {
                  const val = Math.max(1, Number(event.target.value))
                  if (clampedActiveRigIndex === 1) onUpdateProcessor({ maximumPixels: val })
                  else setExtraRigUnits((cur) => cur.map((u, idx) => (idx === clampedActiveRigIndex - 2 ? { ...u, maximumPixels: val } : u)))
                }} /></label>
                <label>Pixels / port<input type="number" min="1" value={editedRigUnit.maximumPixelsPerPort} onChange={(event) => {
                  const val = Math.max(1, Number(event.target.value))
                  if (clampedActiveRigIndex === 1) onUpdateProcessor({ maximumPixelsPerPort: val })
                  else setExtraRigUnits((cur) => cur.map((u, idx) => (idx === clampedActiveRigIndex - 2 ? { ...u, maximumPixelsPerPort: val } : u)))
                }} /></label>
                <label>Output ports<input type="number" min="1" value={editedRigUnit.outputPorts} onChange={(event) => handleEditedUnitPortsChange({ outputPorts: Math.max(1, Number(event.target.value)) })} /></label>
                <label>Spare ports<input type="number" min="0" value={editedRigUnit.sparePorts} onChange={(event) => handleEditedUnitPortsChange({ sparePorts: Math.max(0, Number(event.target.value)) })} /></label>
              </div>
              {processorLoad.status === 'planning' ? (
                <div className="cable-plan-grid">
                  <span>Pixel load<strong>{processorLoad.totalPixels.toLocaleString()}</strong></span>
                  <span>Utilization<strong>{(processorLoad.utilization * 100).toFixed(1)}%</strong></span>
                  <span>Ports required<strong>{processorLoad.portsRequired}</strong></span>
                  <span>Active ports<strong>{processorLoad.portsAvailable}</strong></span>
                </div>
              ) : (
                <p className="pixel-map-warning" role="alert">{processorLoad.warnings.join(' ')}</p>
              )}
              {processorLoad.notices && processorLoad.notices.length > 0 && (
                <p className="adv-pending-note">{processorLoad.notices.join(' ')}</p>
              )}
              <small>Planning check only · confirm processor model, receiving cards, scan mode, bit depth, and manufacturer limits.</small>
            </div>

            <div className="port-plan">
              <p className="app-kicker">Processor port plan</p>
              {portAssignment.status === 'blocked' ? (
                <div className="pixel-map-warning port-plan-warning" role="alert">
                  <strong>Not enough active ports for the required chains.</strong>
                  <span>Required chains: {engineering.chainsRequired}</span>
                  <span>Available active ports: {engineering.availableActivePorts}</span>
                  <small>{portAssignment.warnings.join(' ')}</small>
                </div>
              ) : (
                <div className="port-plan-grid">
                  {portAssignment.assignments.map((assignment) => <span key={assignment.chain}>Chain {assignment.chain} → Port {assignment.port}</span>)}
                  {portAssignment.sparePorts.length > 0 && <span className="port-plan-spare">Spare ports: {portAssignment.sparePorts.join(', ')}</span>}
                </div>
              )}
            </div>

            <div className="cable-plan">
              <p className="app-kicker">Cable plan</p>
              <div className="cable-plan-grid">
                <span>Data cables<strong>{cablePlan.dataCableCount}</strong></span>
                <span>Power cables<strong>{cablePlan.powerCableCount}</strong></span>
                <span>Data length<strong>{cablePlan.totalDataLengthM.toFixed(1)} m</strong></span>
                <span>Power length<strong>{cablePlan.powerLengthM.toFixed(1)} m</strong></span>
              </div>
              <small>Planning estimate · confirm physical routing and manufacturer cable limits before installation.</small>
            </div>
          </div>
          {portAssignment.status !== 'blocked' && (engineering.warnings.length > 0 || portAssignment.warnings.length > 0) && (
            <p className="pixel-map-warning" role="alert">{[...engineering.warnings, ...portAssignment.warnings].join(' ')}</p>
          )}
        </section>

        <section id="adv-sec-power" className="adv-block" aria-label="Power, circuits and support load">
          <div className="adv-block-header">
            <div>
              <p className="app-kicker">3 · Electrical &amp; rigging estimate</p>
              <h3>Power, circuit grouping &amp; load</h3>
            </div>
          </div>
          <div className="pixel-map-toolbar adv-power-inputs">
            <label>Power basis<select value={pixelSettings.powerBasis} onChange={(event) => onUpdateSettings({ powerBasis: event.target.value as PixelMapSettings['powerBasis'] })}><option value="unknown">Unknown</option><option value="watts-per-square-metre">W/m²</option><option value="watts-per-panel">W/panel</option><option value="watts-per-set">W/set</option></select></label>
            <label>Max W<input type="number" min="0" value={pixelSettings.powerMaximum} onChange={(event) => onUpdateSettings({ powerMaximum: Number(event.target.value) })} /></label>
            <label>Circuit A<input type="number" min="1" value={pixelSettings.circuitAmps ?? 32} onChange={(event) => onUpdateSettings({ circuitAmps: Number(event.target.value) })} /></label>
            <label>Utilization %<input type="number" min="10" max="100" value={Math.round((pixelSettings.circuitUtilizationLimit ?? 0.8) * 100)} onChange={(event) => onUpdateSettings({ circuitUtilizationLimit: Number(event.target.value) / 100 })} /></label>
          </div>
          <div className="pixel-map-plans-grid adv-power-grid">
            <div className="power-plan">
              <p className="app-kicker">Power and load plan</p>
              {powerLoad.status === 'planning' ? (
                <div className="cable-plan-grid">
                  <span>Maximum<strong>{powerLoad.maximumWatts} W</strong></span>
                  <span>Typical<strong>{powerLoad.typicalWatts ?? '—'} W</strong></span>
                  <span>Planned max<strong>{powerLoad.plannedMaximumWatts} W</strong></span>
                  <span>Current<strong>{powerLoad.maximumCurrentA?.toFixed(1)} A</strong></span>
                </div>
              ) : (
                <p className="adv-pending-note">{powerLoad.warnings.join(' ')}</p>
              )}
              <small>Planning estimate · electrical design requires verified product data and qualified review.</small>
            </div>

            {circuitPlan && (
              <div className="circuit-plan">
                <p className="app-kicker">Circuit grouping estimate</p>
                <div className="cable-plan-grid">
                  <span>Circuits<strong>{circuitPlan.circuitsRequired}</strong></span>
                  <span>Current / circuit<strong>{circuitPlan.currentPerCircuitA.toFixed(1)} A</strong></span>
                  <span>Basis<strong>{pixelSettings.circuitAmps ?? 32} A @ {Math.round((pixelSettings.circuitUtilizationLimit ?? 0.8) * 100)}%</strong></span>
                </div>
                <small>{circuitPlan.warnings.join(' ') || 'Distribute load evenly; verify phase balance, protective devices, cable sizing, and local code with a qualified electrician.'}</small>
              </div>
            )}

            <div className="support-plan">
              <p className="app-kicker">Support and load plan</p>
              {supportLoad.status === 'planning' ? (
                <div className="cable-plan-grid">
                  <span>Display weight<strong>{supportLoad.displayWeightKg.toFixed(1)} kg</strong></span>
                  <span>Design weight<strong>{supportLoad.designWeightKg.toFixed(1)} kg</strong></span>
                </div>
              ) : (
                <p className="adv-pending-note">{supportLoad.warnings.join(' ')}</p>
              )}
              <small>Planning estimate · not structural approval; verify with a qualified engineer.</small>
            </div>
          </div>
        </section>

        <section id="adv-sec-saved" className="adv-block" aria-label="Saved advanced wiring diagrams">
          <div className="adv-block-header">
            <div>
              <p className="app-kicker">4 · Separate advanced list</p>
              <h3>Saved wiring &amp; cable diagrams</h3>
            </div>
          </div>
          <SentScreensGallery
            items={advancedScreens}
            activeId={activeWiringId}
            title="Saved Advanced Wiring Diagrams"
            emptyText='No wiring diagrams saved yet. Plot cables above and click "Save Wiring Copy" to add.'
            exportFilename="advanced_wiring_list.json"
            sectionClassName="sent-screens-section adv-sent-section"
            onLoad={handleLoadWiringItem}
            onSaveItem={handleSaveExistingWiringItem}
            onRenameItem={(id, nextLabel) => onAdvancedScreensChange(advancedScreens.map((entry) => (entry.id === id ? { ...entry, label: nextLabel } : entry)))}
            onDeleteItem={(id) => {
              if (activeWiringId === id) setActiveWiringId(undefined)
              onAdvancedScreensChange(advancedScreens.filter((entry) => entry.id !== id))
            }}
            onClearAll={() => { setActiveWiringId(undefined); onAdvancedScreensChange([]) }}
            onImportList={(imported) => {
              const seen = new Set(advancedScreens.map((i) => i.id))
              onAdvancedScreensChange([...advancedScreens, ...imported.filter((i) => !seen.has(i.id))])
            }}
          />
        </section>
      </div>
    </details>
  )
}
