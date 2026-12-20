import { useEffect, useMemo, useRef, useState } from 'react'
import { generatePixelMapAsync } from '../../domain/layout/pixel-map-async'
import { assignChainsToPorts, planPixelMapChains } from '../../domain/layout/pixel-map-engineering'
import { suggestPixelMapCablePlan } from '../../domain/layout/cable-plan'
import { calculateProjectPowerLoad } from '../../domain/led/project-power-load'
import { calculateProjectSupportLoad } from '../../domain/led/project-support-load'
import { calculateProcessorLoad } from '../../domain/led/processor-calculation'
import {
  computeEffectiveProcessorSpecs,
  findProcessorProfileByModel,
  getDefaultProcessorProfile,
  getProcessorProfile,
  type ColorBitDepth,
} from '../../domain/led/processor-profiles'
import { planPowerCircuits } from '../../domain/led/circuit-planning'
import { createDefaultPixelMapSettings, normalizePixelMapSettings } from './pixel-map-settings-model'
import type { PixelMapSettings, ProjectScreen } from '../../domain/project/project-commands'
import type { HardwareProfile } from '../../domain/led/profile-types'
import { ScreenBuilder } from '../screen-builder/ScreenBuilder'
import { calculatePixelMapAreaM2 } from './pixel-map-area'
import { PixelMapCanvas, type SentPixelMapPayload } from './PixelMapCanvas'
import { PixelMapStylePanel } from './PixelMapStylePanel'
import { PixelMapAdvancedSection } from './PixelMapAdvancedSection'
import { SentScreensGallery } from './SentScreensGallery'
import {
  applyMergePairs,
  applySplitTiles,
  normalizeMergedPanelsForGrid,
  resolveTilesFromKeys,
  summarizePanelCounts,
} from './tile-layout'
import {
  UNIT_SUFFIX,
  buildSpecificationLines,
  createDefaultAppearance,
  formatUnitValue,
  metersToUnit,
  type LengthUnit,
  type PixelMapAppearance,
  type SelectionGrid,
} from './pixel-map-appearance'

type PixelMapViewProps = {
  columns: number
  rows: number
  screen?: ProjectScreen
  screenName?: string
  onScreenNameChange?: (name: string) => void
  onSaveScreen?: (screen: ProjectScreen, profile?: HardwareProfile) => Promise<void>
  onDraftChange?: (screen: ProjectScreen) => void
  onProfileSelect?: (profile: HardwareProfile) => void
  onSendToCanvas?: (payload: SentPixelMapPayload) => void
  sentPixelMaps?: SentPixelMapPayload[]
  onSentPixelMapsChange?: (items: SentPixelMapPayload[]) => void
  advancedScreens?: SentPixelMapPayload[]
  onAdvancedScreensChange?: (items: SentPixelMapPayload[]) => void
  screenWidthM?: number
  screenHeightM?: number
  cabinetWidthM?: number
  cabinetHeightM?: number
  cabinetPixelWidth?: number
  cabinetPixelHeight?: number
  disabledPanels?: string[]
  settings?: Partial<PixelMapSettings>
  onSettingsChange?: (settings: PixelMapSettings) => void
  processorProfile?: import('../../domain/led/profile-types').ProcessorProfile
}

export function PixelMapView({
  columns,
  rows,
  screen,
  screenName,
  onScreenNameChange,
  onSaveScreen,
  onDraftChange,
  onProfileSelect,
  onSendToCanvas,
  sentPixelMaps,
  onSentPixelMapsChange,
  advancedScreens,
  onAdvancedScreensChange,
  screenWidthM,
  screenHeightM,
  cabinetWidthM,
  cabinetHeightM,
  cabinetPixelWidth,
  cabinetPixelHeight,
  disabledPanels: legacyDisabledPanels,
  settings,
  onSettingsChange,
  processorProfile,
}: PixelMapViewProps) {
  const initialName = screenName ?? screen?.name ?? 'Main wall'
  const [name, setName] = useState(initialName)
  const [defineOpen, setDefineOpen] = useState(() => !screen && Boolean(onSaveScreen))
  const [liveScreen, setLiveScreen] = useState<ProjectScreen | undefined>(screen)
  const [loadedScreen, setLoadedScreen] = useState<ProjectScreen | undefined>(screen)
  const [builderSyncKey, setBuilderSyncKey] = useState(0)
  const [unit, setUnit] = useState<LengthUnit>('meter')
  const [appearance, setAppearance] = useState<PixelMapAppearance>(() => createDefaultAppearance(initialName))
  const [customTextSynced, setCustomTextSynced] = useState(true)
  const [selection, setSelection] = useState<SelectionGrid | null>(null)
  const [selectedPanels, setSelectedPanels] = useState<string[]>([])
  const [localSentScreens, setLocalSentScreens] = useState<SentPixelMapPayload[]>([])
  const [localAdvancedScreens, setLocalAdvancedScreens] = useState<SentPixelMapPayload[]>([])
  const [activeSentId, setActiveSentId] = useState<string | undefined>()
  const captureCanvasRef = useRef<(() => SentPixelMapPayload | null) | null>(null)
  const lastScreenPropRef = useRef<string | undefined>(screen ? JSON.stringify(screen) : undefined)
  const lastIncomingNameRef = useRef<string | undefined>(screenName !== undefined ? screenName : screen?.name)
  const defaultProc = getDefaultProcessorProfile()
  const initialHasProcessor = Boolean(settings?.processorModel || settings?.processorMaximumPixels || processorProfile)
  const initialProcessorDataPorts = settings?.dataPorts ?? (processorProfile?.outputPorts ?? (initialHasProcessor ? undefined : defaultProc.outputPorts))
  const initialProcessorSparePorts = settings?.sparePorts ?? (processorProfile?.sparePortsRecommended ?? (initialHasProcessor ? undefined : defaultProc.sparePortsRecommended))
  const initial = normalizePixelMapSettings({
    ...createDefaultPixelMapSettings(),
    ...(initialProcessorDataPorts !== undefined ? { dataPorts: initialProcessorDataPorts } : {}),
    ...(initialProcessorSparePorts !== undefined ? { sparePorts: initialProcessorSparePorts } : {}),
    ...settings,
    ...(legacyDisabledPanels ? { disabledPanels: legacyDisabledPanels } : {}),
  })
  const [pixelSettings, setPixelSettings] = useState<PixelMapSettings>(initial)
  const activeScreen = liveScreen ?? loadedScreen ?? screen
  const activeSentScreens = sentPixelMaps ?? localSentScreens
  const activeAdvancedScreens = advancedScreens ?? localAdvancedScreens
  const effectiveColumns = activeScreen?.cabinetColumns ?? columns
  const effectiveRows = activeScreen?.cabinetRows ?? rows
  const effectiveCabinetWidthM = activeScreen?.cabinetWidthM ?? cabinetWidthM ?? 0.5
  const effectiveCabinetHeightM = activeScreen?.cabinetHeightM ?? cabinetHeightM ?? 0.5
  const effectiveScreenWidthM = activeScreen?.widthM ?? screenWidthM ?? effectiveColumns * effectiveCabinetWidthM
  const effectiveScreenHeightM = activeScreen?.heightM ?? screenHeightM ?? effectiveRows * effectiveCabinetHeightM
  const effectiveCabinetPixelWidth = activeScreen?.cabinetPixelWidth ?? cabinetPixelWidth ?? pixelSettings.cabinetPixelWidth ?? 128
  const effectiveCabinetPixelHeight = activeScreen?.cabinetPixelHeight ?? cabinetPixelHeight ?? pixelSettings.cabinetPixelHeight ?? 128
  const { pattern, disabledPanels } = pixelSettings
  const mergedPanels = useMemo(
    () => normalizeMergedPanelsForGrid(pixelSettings.mergedPanels, effectiveColumns, effectiveRows),
    [pixelSettings.mergedPanels, effectiveColumns, effectiveRows],
  )
  const [status, setStatus] = useState('Ready')
  const [processorPlan, setProcessorPlan] = useState(() => {
    const matched = findProcessorProfileByModel(settings?.processorModel ?? processorProfile?.model) ?? (initialHasProcessor ? undefined : defaultProc)
    return {
      maximumPixels: settings?.processorMaximumPixels ?? processorProfile?.maximumPixels ?? matched?.maximumPixels ?? 0,
      maximumPixelsPerPort: settings?.processorMaximumPixelsPerPort ?? processorProfile?.maximumPixelsPerPort ?? matched?.maximumPixelsPerPort ?? 0,
      outputPorts: settings?.processorOutputPorts ?? processorProfile?.outputPorts ?? matched?.outputPorts ?? 0,
      sparePorts: settings?.processorSparePorts ?? processorProfile?.sparePortsRecommended ?? matched?.sparePortsRecommended ?? 0,
      model: settings?.processorModel ?? processorProfile?.model ?? matched?.model ?? 'Processor not configured',
      confidence: settings?.processorConfidence ?? processorProfile?.reviewState ?? matched?.reviewState ?? 'unverified',
      maxWidthPx: matched?.maxWidthPx,
      maxHeightPx: matched?.maxHeightPx,
      minWidthPx: matched?.minWidthPx,
      minHeightPx: matched?.minHeightPx,
    }
  })

  useEffect(() => {
    const incoming = screenName !== undefined ? screenName : screen?.name
    if (incoming === undefined || incoming === lastIncomingNameRef.current) return
    lastIncomingNameRef.current = incoming
    setName(incoming)
    if (customTextSynced) {
      setAppearance((current) => ({ ...current, customText: incoming }))
    }
  }, [screenName, screen?.name, customTextSynced])

  useEffect(() => {
    const serialized = screen ? JSON.stringify(screen) : undefined
    if (serialized === lastScreenPropRef.current) return
    lastScreenPropRef.current = serialized
    setLoadedScreen(screen)
    setLiveScreen(screen)
  }, [screen])

  useEffect(() => {
    if (!settings) return
    setPixelSettings(normalizePixelMapSettings({ ...createDefaultPixelMapSettings(), ...settings }))
    if (settings.processorModel !== undefined || settings.processorMaximumPixels !== undefined) {
      const matched = findProcessorProfileByModel(settings.processorModel)
      setProcessorPlan((current) => ({
        maximumPixels: settings.processorMaximumPixels ?? matched?.maximumPixels ?? current.maximumPixels,
        maximumPixelsPerPort: settings.processorMaximumPixelsPerPort ?? matched?.maximumPixelsPerPort ?? current.maximumPixelsPerPort,
        outputPorts: settings.processorOutputPorts ?? matched?.outputPorts ?? current.outputPorts,
        sparePorts: settings.processorSparePorts ?? matched?.sparePortsRecommended ?? current.sparePorts,
        model: settings.processorModel ?? matched?.model ?? current.model,
        confidence: settings.processorConfidence ?? matched?.reviewState ?? current.confidence,
        maxWidthPx: matched?.maxWidthPx,
        maxHeightPx: matched?.maxHeightPx,
        minWidthPx: matched?.minWidthPx,
        minHeightPx: matched?.minHeightPx,
      }))
    }
  }, [settings])

  useEffect(() => {
    let current = true
    setStatus('Generating…')
    generatePixelMapAsync({ columns: effectiveColumns, rows: effectiveRows, pattern, disabledPanels }).then(() => {
      if (current) setStatus('Ready')
    }).catch(() => current && setStatus('Unable to generate map'))
    return () => { current = false }
  }, [effectiveColumns, effectiveRows, pattern, disabledPanels])

  function updateSettings(next: Partial<PixelMapSettings>) { setPixelSettings((current) => { const normalized = normalizePixelMapSettings({ ...current, ...next }); onSettingsChange?.(normalized); return normalized }) }
  function updateProcessor(next: Partial<typeof processorPlan>) {
    setProcessorPlan((current) => {
      const nextPlan = { ...current, ...next }
      updateSettings({
        processorModel: nextPlan.model,
        ...(nextPlan.maximumPixels > 0 ? { processorMaximumPixels: nextPlan.maximumPixels } : {}),
        ...(nextPlan.maximumPixelsPerPort > 0 ? { processorMaximumPixelsPerPort: nextPlan.maximumPixelsPerPort } : {}),
        ...(nextPlan.outputPorts > 0 ? { processorOutputPorts: nextPlan.outputPorts } : {}),
        processorSparePorts: nextPlan.sparePorts,
        processorConfidence: nextPlan.confidence,
      })
      return nextPlan
    })
  }

  function selectProcessorPreset(presetId: string) {
    if (presetId === 'custom') {
      updateProcessor({
        model: processorPlan.model === defaultProc.model ? 'Custom processor' : processorPlan.model,
        confidence: 'unverified',
        maxWidthPx: undefined,
        maxHeightPx: undefined,
        minWidthPx: undefined,
        minHeightPx: undefined,
      })
      return
    }
    const chosen = getProcessorProfile(presetId)
    if (!chosen) return
    const nextPlan = {
      model: chosen.model,
      maximumPixels: chosen.maximumPixels,
      maximumPixelsPerPort: chosen.maximumPixelsPerPort,
      outputPorts: chosen.outputPorts,
      sparePorts: chosen.sparePortsRecommended,
      confidence: chosen.reviewState,
      maxWidthPx: chosen.maxWidthPx,
      maxHeightPx: chosen.maxHeightPx,
      minWidthPx: chosen.minWidthPx,
      minHeightPx: chosen.minHeightPx,
    }
    setProcessorPlan(nextPlan)
    updateSettings({
      processorModel: chosen.model,
      processorMaximumPixels: chosen.maximumPixels,
      processorMaximumPixelsPerPort: chosen.maximumPixelsPerPort,
      processorOutputPorts: chosen.outputPorts,
      processorSparePorts: chosen.sparePortsRecommended,
      processorConfidence: chosen.reviewState,
      dataPorts: chosen.outputPorts,
      sparePorts: chosen.sparePortsRecommended,
    })
  }
  function toggle(key: string) { updateSettings({ disabledPanels: disabledPanels.includes(key) ? disabledPanels.filter((value) => value !== key) : [...disabledPanels, key] }) }
  function enablePanels(keys: string[]) {
    const target = new Set(keys)
    updateSettings({ disabledPanels: disabledPanels.filter((key) => !target.has(key)) })
  }
  function disablePanels(keys: string[]) {
    updateSettings({ disabledPanels: [...new Set([...disabledPanels, ...keys])] })
  }
  function handleMergeTiles(pairs: Array<[string, string]>, orientation: 'vertical' | 'horizontal', keepSelection = false) {
    const next = applyMergePairs(pairs, orientation, mergedPanels, disabledPanels)
    updateSettings({ mergedPanels: next.mergedPanels, disabledPanels: next.disabledPanels })
    if (keepSelection) {
      const mergedKeys = pairs.map(([keyA, keyB]) => {
        const [cA, rA] = keyA.split(',').map(Number)
        const [cB, rB] = keyB.split(',').map(Number)
        return `${Math.min(cA, cB)},${Math.min(rA, rB)}`
      })
      setSelectedPanels(mergedKeys)
      setSelection(null)
    } else {
      setSelectedPanels([])
      setSelection(null)
    }
  }
  function handleSplitTiles(keys: string[], keepSelection = false) {
    const coveredAfterSplit = keepSelection
      ? resolveTilesFromKeys(keys, effectiveColumns, effectiveRows, mergedPanels).flatMap((tile) => tile.coveredKeys)
      : []
    const next = applySplitTiles(keys, mergedPanels, disabledPanels)
    updateSettings({ mergedPanels: next.mergedPanels, disabledPanels: next.disabledPanels })
    setSelectedPanels(keepSelection ? coveredAfterSplit : [])
    setSelection(null)
  }

  const totalWidthPx = effectiveColumns * effectiveCabinetPixelWidth
  const totalHeightPx = effectiveRows * effectiveCabinetPixelHeight
  const { totalPanels, enabledPanels: activePanelCount } = useMemo(
    () => summarizePanelCounts({ columns: effectiveColumns, rows: effectiveRows, disabledPanels, mergedPanels }),
    [effectiveColumns, effectiveRows, disabledPanels, mergedPanels],
  )

  const specLines = useMemo(() => buildSpecificationLines({
    widthMeters: effectiveScreenWidthM,
    heightMeters: effectiveScreenHeightM,
    unit,
    columns: effectiveColumns,
    rows: effectiveRows,
    totalPanels,
    enabledPanels: activePanelCount,
    widthPixels: totalWidthPx,
    heightPixels: totalHeightPx,
    oneLineText: appearance.oneLineText,
    format: appearance.specificationFormat,
  }), [effectiveScreenWidthM, effectiveScreenHeightM, unit, effectiveColumns, effectiveRows, totalPanels, activePanelCount, totalWidthPx, totalHeightPx, appearance.oneLineText, appearance.specificationFormat])

  const unitSuffix = UNIT_SUFFIX[unit]
  const canvasInfoText = `Total Resolution: ${totalWidthPx}×${totalHeightPx} px | Panels: ${effectiveColumns}×${effectiveRows} | Total Panels: ${totalPanels} | Enabled Panels: ${activePanelCount} | Size: ${formatUnitValue(metersToUnit(effectiveScreenWidthM, unit))} ${unitSuffix} × ${formatUnitValue(metersToUnit(effectiveScreenHeightM, unit))} ${unitSuffix}`

  const engineering = planPixelMapChains({ panelCount: activePanelCount, panelsPerChain: pixelSettings.panelsPerChain, dataPorts: pixelSettings.dataPorts, sparePorts: pixelSettings.sparePorts })
  const portAssignment = assignChainsToPorts({ chainsRequired: engineering.chainsRequired, dataPorts: pixelSettings.dataPorts, sparePorts: pixelSettings.sparePorts })
  const cablePlan = suggestPixelMapCablePlan({ chains: portAssignment.assignments.map((assignment) => ({ chain: assignment.chain, port: assignment.port, panelCount: Math.min(pixelSettings.panelsPerChain, Math.max(1, activePanelCount - ((assignment.chain - 1) * pixelSettings.panelsPerChain))), routeLengthM: Math.min(pixelSettings.cableStandardLengthM, Math.max(1, effectiveColumns * 0.5)) })), cableStandardLengthM: pixelSettings.cableStandardLengthM, serviceLoopM: pixelSettings.serviceLoopM, powerCablePerPanelM: pixelSettings.powerCablePerPanelM })
  const powerLoad = calculateProjectPowerLoad({ areaM2: calculatePixelMapAreaM2({ columns: effectiveColumns, rows: effectiveRows, screenWidthM: effectiveScreenWidthM, screenHeightM: effectiveScreenHeightM, cabinetWidthM: effectiveCabinetWidthM, cabinetHeightM: effectiveCabinetHeightM }), panelCount: activePanelCount, profile: { basis: pixelSettings.powerBasis, maximum: pixelSettings.powerMaximum || undefined, typical: pixelSettings.powerTypical || undefined, confidence: pixelSettings.powerConfidence, voltageV: pixelSettings.powerVoltageV, designMargin: pixelSettings.powerDesignMargin } })
  const supportLoad = calculateProjectSupportLoad({ panelCount: activePanelCount, profile: { panelWeightKg: pixelSettings.supportPanelWeightKg, additionalStructureWeightKg: pixelSettings.supportStructureWeightKg, safetyFactor: pixelSettings.supportSafetyFactor, confidence: pixelSettings.supportConfidence } })
  const refreshRateHz = pixelSettings.processorRefreshRateHz ?? 60
  const bitDepth: ColorBitDepth = pixelSettings.processorBitDepth ?? 8
  const effectiveProcessorSpecs = computeEffectiveProcessorSpecs({
    baseMaximumPixels: processorPlan.maximumPixels,
    basePixelsPerPort: processorPlan.maximumPixelsPerPort,
    outputPorts: processorPlan.outputPorts,
    refreshRateHz,
    bitDepth,
  })
  const processorLoad = calculateProcessorLoad({
    widthPixels: totalWidthPx,
    heightPixels: totalHeightPx,
    maximumPixels: effectiveProcessorSpecs.effectiveMaximumPixels,
    maximumPixelsPerPort: effectiveProcessorSpecs.effectivePixelsPerPort,
    outputPorts: processorPlan.outputPorts,
    sparePortsRecommended: processorPlan.sparePorts,
    maxWidthPx: processorPlan.maxWidthPx,
    maxHeightPx: processorPlan.maxHeightPx,
    minWidthPx: processorPlan.minWidthPx,
    minHeightPx: processorPlan.minHeightPx,
  })
  const circuitPlan = powerLoad.plannedMaximumWatts ? planPowerCircuits({ plannedMaximumWatts: powerLoad.plannedMaximumWatts, voltageV: pixelSettings.powerVoltageV, circuitAmps: pixelSettings.circuitAmps ?? 32, utilizationLimit: pixelSettings.circuitUtilizationLimit ?? 0.8 }) : undefined

  function handleScreenNameInput(nextName: string) {
    setName(nextName)
    if (customTextSynced) {
      setAppearance((current) => ({ ...current, customText: nextName }))
    }
  }

  function handleAppearanceChange(next: PixelMapAppearance) {
    if (next.customText !== appearance.customText) {
      setCustomTextSynced(next.customText === name)
    }
    setAppearance(next)
  }

  function commitScreenName() {
    const nextName = name.trim() || 'Main wall'
    setName(nextName)
    if (customTextSynced) {
      setAppearance((current) => ({ ...current, customText: nextName }))
    }
    if (nextName !== (screenName ?? screen?.name ?? 'Main wall')) onScreenNameChange?.(nextName)
  }

  function buildEnrichedSentPayload(base: SentPixelMapPayload): SentPixelMapPayload {
    const snapshotScreen: ProjectScreen = activeScreen
      ? structuredClone(activeScreen)
      : {
          id: 'screen-1',
          name,
          geometry: 'rectangular',
          widthM: effectiveScreenWidthM,
          heightM: effectiveScreenHeightM,
          pitchMm: 3.9,
          cabinetColumns: effectiveColumns,
          cabinetRows: effectiveRows,
          cabinetWidthM: effectiveCabinetWidthM,
          cabinetHeightM: effectiveCabinetHeightM,
          cabinetPixelWidth: effectiveCabinetPixelWidth,
          cabinetPixelHeight: effectiveCabinetPixelHeight,
          roundingMode: 'manual',
          manualCabinetColumns: effectiveColumns,
          manualCabinetRows: effectiveRows,
        }
    return {
      ...base,
      label: base.label || name,
      widthM: effectiveScreenWidthM,
      heightM: effectiveScreenHeightM,
      cabinetWidthM: effectiveCabinetWidthM,
      cabinetHeightM: effectiveCabinetHeightM,
      cabinetPixelWidth: effectiveCabinetPixelWidth,
      cabinetPixelHeight: effectiveCabinetPixelHeight,
      unit,
      snapshot: {
        screen: { ...snapshotScreen, name },
        unit,
        appearance: structuredClone(appearance),
        customTextSynced,
        drawnLines: [],
        lineCounter: 1,
        settings: structuredClone(pixelSettings),
      },
    }
  }

  function updateSentScreensList(next: SentPixelMapPayload[]) {
    if (sentPixelMaps === undefined) setLocalSentScreens(next)
    onSentPixelMapsChange?.(next)
  }

  function updateAdvancedScreensList(next: SentPixelMapPayload[]) {
    if (advancedScreens === undefined) setLocalAdvancedScreens(next)
    onAdvancedScreensChange?.(next)
  }

  function handleSendToCanvas(base: SentPixelMapPayload) {
    const enriched = buildEnrichedSentPayload(base)
    setActiveSentId(enriched.id)
    if (sentPixelMaps === undefined) {
      setLocalSentScreens((current) => [enriched, ...current])
    } else if (!onSendToCanvas) {
      onSentPixelMapsChange?.([enriched, ...sentPixelMaps])
    }
    onSendToCanvas?.(enriched)
  }

  function handleLoadSentScreen(item: SentPixelMapPayload) {
    const snap = item.snapshot
    const targetScreen: ProjectScreen = snap?.screen
      ? structuredClone(snap.screen)
      : {
          id: activeScreen?.id ?? 'screen-1',
          name: item.label || 'Main wall',
          geometry: 'rectangular',
          widthM: item.widthM ?? item.columns * (item.cabinetWidthM ?? 0.5),
          heightM: item.heightM ?? item.rows * (item.cabinetHeightM ?? 0.5),
          pitchMm: activeScreen?.pitchMm ?? 3.9,
          cabinetColumns: item.columns,
          cabinetRows: item.rows,
          cabinetWidthM: item.cabinetWidthM ?? 0.5,
          cabinetHeightM: item.cabinetHeightM ?? 0.5,
          cabinetPixelWidth: item.cabinetPixelWidth ?? Math.max(1, Math.round(item.widthPx / Math.max(1, item.columns))),
          cabinetPixelHeight: item.cabinetPixelHeight ?? Math.max(1, Math.round(item.heightPx / Math.max(1, item.rows))),
          roundingMode: activeScreen?.roundingMode ?? 'manual',
          manualCabinetColumns: item.columns,
          manualCabinetRows: item.rows,
        }
    const nextName = item.label || targetScreen.name || 'Main wall'
    setActiveSentId(item.id)
    setName(nextName)
    setUnit(snap?.unit ?? item.unit ?? 'meter')
    setCustomTextSynced(snap?.customTextSynced ?? false)
    setAppearance(snap?.appearance ? structuredClone(snap.appearance) : createDefaultAppearance(nextName))
    setSelection(null)
    setSelectedPanels([])
    setLoadedScreen(targetScreen)
    setLiveScreen(targetScreen)
    setBuilderSyncKey((current) => current + 1)
    if (snap?.settings) {
      updateSettings(structuredClone(snap.settings))
    } else {
      updateSettings({ disabledPanels: [...item.disabledPanels], mergedPanels: undefined })
    }
  }

  function handleSaveToSentItem(itemId: string) {
    const captured = captureCanvasRef.current?.()
    if (!captured) return
    const existing = activeSentScreens.find((entry) => entry.id === itemId)
    const enriched = buildEnrichedSentPayload({
      ...captured,
      id: itemId,
      label: existing?.label || captured.label,
      createdAt: existing?.createdAt ?? Date.now(),
    })
    setActiveSentId(itemId)
    updateSentScreensList(activeSentScreens.map((entry) => (entry.id === itemId ? enriched : entry)))
  }

  function handleRenameSentItem(itemId: string, nextLabel: string) {
    updateSentScreensList(activeSentScreens.map((entry) => (
      entry.id === itemId
        ? {
            ...entry,
            label: nextLabel,
            ...(entry.snapshot ? { snapshot: { ...entry.snapshot, screen: { ...entry.snapshot.screen, name: nextLabel } } } : {}),
          }
        : entry
    )))
  }

  function handleDeleteSentItem(itemId: string) {
    if (activeSentId === itemId) setActiveSentId(undefined)
    updateSentScreensList(activeSentScreens.filter((entry) => entry.id !== itemId))
  }

  function handleClearSentList() {
    setActiveSentId(undefined)
    updateSentScreensList([])
  }

  function handleImportSentList(imported: SentPixelMapPayload[]) {
    const existingIds = new Set(activeSentScreens.map((item) => item.id))
    const merged = [...activeSentScreens, ...imported.filter((item) => !existingIds.has(item.id))]
    updateSentScreensList(merged)
  }

  function handleResetLed() {
    setSelection(null)
    setSelectedPanels([])
    updateSettings({ disabledPanels: [], mergedPanels: undefined })
  }

  function handleResetAll() {
    const defaultScreen: ProjectScreen = {
      id: screen?.id ?? 'screen-1',
      name,
      geometry: 'rectangular',
      widthM: 6,
      heightM: 3,
      pitchMm: 3.9,
      cabinetColumns: 12,
      cabinetRows: 6,
      cabinetWidthM: 0.5,
      cabinetHeightM: 0.5,
      cabinetPixelWidth: 128,
      cabinetPixelHeight: 128,
      roundingMode: 'round-up',
      manualCabinetColumns: 12,
      manualCabinetRows: 6,
    }
    setUnit('meter')
    setCustomTextSynced(true)
    setAppearance(createDefaultAppearance(name))
    setSelection(null)
    setSelectedPanels([])
    setLoadedScreen(defaultScreen)
    setLiveScreen(defaultScreen)
    setProcessorPlan({
      model: defaultProc.model,
      maximumPixels: defaultProc.maximumPixels,
      maximumPixelsPerPort: defaultProc.maximumPixelsPerPort,
      outputPorts: defaultProc.outputPorts,
      sparePorts: defaultProc.sparePortsRecommended,
      confidence: defaultProc.reviewState,
      maxWidthPx: defaultProc.maxWidthPx,
      maxHeightPx: defaultProc.maxHeightPx,
      minWidthPx: defaultProc.minWidthPx,
      minHeightPx: defaultProc.minHeightPx,
    })
    updateSettings({
      disabledPanels: [],
      mergedPanels: undefined,
      dataPorts: defaultProc.outputPorts,
      sparePorts: defaultProc.sparePortsRecommended,
      processorModel: defaultProc.model,
      processorMaximumPixels: defaultProc.maximumPixels,
      processorMaximumPixelsPerPort: defaultProc.maximumPixelsPerPort,
      processorOutputPorts: defaultProc.outputPorts,
      processorSparePorts: defaultProc.sparePortsRecommended,
      processorConfidence: defaultProc.reviewState,
      processorRefreshRateHz: 60,
      processorBitDepth: 8,
      smartTopologyMode: 'auto-port',
      processorZoneSplitMode: 'left-right',
    })
  }

  const currentReferenceScreen: ProjectScreen = {
    id: activeScreen?.id ?? 'screen-1',
    name,
    geometry: activeScreen?.geometry ?? 'rectangular',
    widthM: effectiveScreenWidthM,
    heightM: effectiveScreenHeightM,
    pitchMm: activeScreen?.pitchMm ?? 3.9,
    cabinetColumns: effectiveColumns,
    cabinetRows: effectiveRows,
    cabinetWidthM: effectiveCabinetWidthM,
    cabinetHeightM: effectiveCabinetHeightM,
    cabinetPixelWidth: effectiveCabinetPixelWidth,
    cabinetPixelHeight: effectiveCabinetPixelHeight,
    roundingMode: activeScreen?.roundingMode ?? 'round-up',
    manualCabinetColumns: effectiveColumns,
    manualCabinetRows: effectiveRows,
  }

  return (
    <section className="pixel-map-view" aria-labelledby="pixel-map-title">
      <div className="view-heading">
        <div><p className="app-kicker">PixelMap · LED grid studio</p><h2 id="pixel-map-title">PixelMap topology</h2></div>
        <div className="pixel-map-header-meta">
          <span className="pixel-map-pill">{effectiveColumns} × {effectiveRows} grid</span>
          <span className="pixel-map-pill">{totalWidthPx} × {totalHeightPx} px</span>
          <span className="pixel-map-pill">Active panels <strong>{activePanelCount}</strong></span>
          {mergedPanels.length > 0 && <span className="pixel-map-pill"><strong>{mergedPanels.length}</strong> merged</span>}
          <span className="pixel-map-pill"><strong>{engineering.chainsRequired}</strong> chains</span>
          <span className="calculation-status">{status}</span>
        </div>
      </div>

      <div className="pixel-map-workspace">
        <aside className="pixel-map-sidebar" aria-label="PixelMap screen controls">
          <fieldset className="pixel-map-identity">
            <legend>Screen identity</legend>
            <label>Screen name<input value={name} onChange={(event) => handleScreenNameInput(event.target.value)} onBlur={commitScreenName} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} /></label>
          </fieldset>

          <section className="pixel-map-tools" aria-label="Define screen tools">
            <div className="pixel-map-tools-header">
              <div><p className="app-kicker">Screen settings</p><h3>Define screen</h3></div>
              <button type="button" className="pixel-map-tools-toggle" aria-expanded={defineOpen} onClick={() => setDefineOpen((open) => !open)}>{defineOpen ? 'Hide tools' : 'Edit screen'}</button>
            </div>
            {defineOpen && (
              <div className="pixel-map-tools-body">
                <ScreenBuilder
                  key={builderSyncKey}
                  embedded
                  screen={loadedScreen ?? screen}
                  screenName={name}
                  unit={unit}
                  onUnitChange={setUnit}
                  onResetAll={handleResetAll}
                  onSave={onSaveScreen}
                  onDraftChange={onDraftChange}
                  onProfileSelect={onProfileSelect}
                  onCalculationChange={(calculatedScreen) => setLiveScreen(calculatedScreen)}
                />
              </div>
            )}
          </section>

          <section className="pixel-map-actions" aria-label="LED reset controls">
            {disabledPanels.length > 0 && (
              <button type="button" className="pixel-map-restore-btn" onClick={() => updateSettings({ disabledPanels: [] })}>
                Enable all LED panels ({disabledPanels.length} off)
              </button>
            )}
            <button type="button" className="pixel-map-reset-btn" onClick={handleResetLed}>
              Reset LED
            </button>
          </section>
        </aside>

        <div className="pixel-map-stage">
          <PixelMapCanvas
            columns={effectiveColumns}
            rows={effectiveRows}
            panelPixelWidth={effectiveCabinetPixelWidth}
            panelPixelHeight={effectiveCabinetPixelHeight}
            pattern={pattern}
            disabledPanels={disabledPanels}
            onTogglePanel={toggle}
            appearance={appearance}
            specLines={specLines}
            canvasInfoText={canvasInfoText}
            exportName={appearance.customTextEnabled && appearance.customText.trim() ? appearance.customText : name}
            selection={selection}
            onSelectionChange={setSelection}
            selectedPanels={selectedPanels}
            onSelectedPanelsChange={setSelectedPanels}
            onEnablePanels={enablePanels}
            onDisablePanels={disablePanels}
            mergedPanels={mergedPanels}
            cabinetWidthM={effectiveCabinetWidthM}
            cabinetHeightM={effectiveCabinetHeightM}
            unit={unit}
            onMergeTiles={handleMergeTiles}
            onSplitTiles={handleSplitTiles}
            onSendToCanvas={onSendToCanvas || onSentPixelMapsChange || sentPixelMaps !== undefined ? handleSendToCanvas : undefined}
            captureRef={captureCanvasRef}
          />
          <p className="pixel-map-help">Click a tile to select it, Ctrl+click to select multiple tiles, click and drag to box-select, double-click to toggle, or use M (merge/split), D (disable/enable), and Esc (clear).</p>
        </div>

        <PixelMapStylePanel
          appearance={appearance}
          onChange={handleAppearanceChange}
          maxWidthPx={totalWidthPx}
          maxHeightPx={totalHeightPx}
        />
      </div>

      {(onSendToCanvas || onSentPixelMapsChange || sentPixelMaps !== undefined) && (
        <SentScreensGallery
          items={activeSentScreens}
          activeId={activeSentId}
          onLoad={handleLoadSentScreen}
          onSaveItem={handleSaveToSentItem}
          onRenameItem={handleRenameSentItem}
          onDeleteItem={handleDeleteSentItem}
          onClearAll={handleClearSentList}
          onImportList={handleImportSentList}
        />
      )}

      <PixelMapAdvancedSection
        activeRef={{
          screen: currentReferenceScreen,
          unit,
          appearance,
          customTextSynced,
          specLines,
          canvasInfoText,
          exportName: appearance.customTextEnabled && appearance.customText.trim() ? appearance.customText : name,
          disabledPanels,
          mergedPanels,
          totalPanels,
        }}
        sentPixelMaps={activeSentScreens}
        advancedScreens={activeAdvancedScreens}
        onAdvancedScreensChange={updateAdvancedScreensList}
        pixelSettings={pixelSettings}
        onUpdateSettings={updateSettings}
        processorPlan={processorPlan}
        effectiveProcessorSpecs={effectiveProcessorSpecs}
        onUpdateProcessor={updateProcessor}
        onSelectProcessorPreset={selectProcessorPreset}
        engineering={engineering}
        portAssignment={portAssignment}
        cablePlan={cablePlan}
        powerLoad={powerLoad}
        supportLoad={supportLoad}
        processorLoad={processorLoad}
        circuitPlan={circuitPlan}
      />
    </section>
  )
}
