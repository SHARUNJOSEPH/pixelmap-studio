import { suggestPixelMapCablePlan } from '../layout/cable-plan'
import { assignChainsToPorts, planPixelMapChains } from '../layout/pixel-map-engineering'
import { planPowerCircuits } from '../led/circuit-planning'
import { calculateProcessorLoad } from '../led/processor-calculation'
import {
  computeEffectiveProcessorSpecs,
  findProcessorProfileByModel,
  getDefaultProcessorProfile,
  type ColorBitDepth,
} from '../led/processor-profiles'
import { calculateProjectPowerLoad } from '../led/project-power-load'
import { calculateProjectSupportLoad } from '../led/project-support-load'
import type { PixelMapSettings, ProjectDocument, ProjectScreen } from '../project/project-commands'
import {
  createScreenSpecPage,
  createSlotFromPixelMap,
  type DocumentPixelMapAsset,
  type DocumentProjectAssets,
  type ProjectDrawingPack,
  type ScreenSpecDrawingPage,
  type ScreenVisualSlot,
} from './drawing-pack'
import {
  formatCompactNumber,
  formatPowerBasisLabel,
  type WiringEngineeringSnapshot,
} from './wiring-engineering-types'

export { formatCompactNumber, formatPowerBasisLabel, type WiringEngineeringSnapshot }

export type WiringAssetLike = {
  id?: string
  label?: string
  columns: number
  rows: number
  widthPx: number
  heightPx: number
  widthM?: number
  heightM?: number
  cabinetWidthM?: number
  cabinetHeightM?: number
  cabinetPixelWidth?: number
  cabinetPixelHeight?: number
  disabledPanels?: string[]
  snapshot?: {
    screen?: Partial<ProjectScreen>
    settings?: Partial<PixelMapSettings>
    engineeringSummary?: WiringEngineeringSnapshot
  }
}

function buildFallbackScreenSettings(screen?: Partial<ProjectScreen>): PixelMapSettings {
  const defaultProc = getDefaultProcessorProfile()
  return {
    pattern: 'serpentine-row',
    panelsPerChain: 12,
    dataPorts: defaultProc.outputPorts,
    sparePorts: defaultProc.sparePortsRecommended,
    cableStandardLengthM: 10,
    serviceLoopM: 2,
    powerCablePerPanelM: 1.5,
    powerBasis: 'unknown',
    powerMaximum: 0,
    powerTypical: 0,
    powerConfidence: 'unverified',
    powerVoltageV: 230,
    powerDesignMargin: 0.15,
    circuitAmps: 32,
    circuitUtilizationLimit: 0.8,
    supportPanelWeightKg: 0,
    supportStructureWeightKg: 0,
    supportSafetyFactor: 1.25,
    supportConfidence: 'unverified',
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
    cabinetPixelWidth: screen?.cabinetPixelWidth ?? 128,
    cabinetPixelHeight: screen?.cabinetPixelHeight ?? 128,
    disabledPanels: [],
  }
}

export function buildWiringEngineeringSnapshotFromProject(
  project: ProjectDocument,
  wiringAsset?: WiringAssetLike,
): WiringEngineeringSnapshot {
  const existing = wiringAsset?.snapshot?.engineeringSummary
  if (existing) {
    return structuredClone(existing)
  }

  const snapScreen = wiringAsset?.snapshot?.screen
  const matchedScreen =
    (snapScreen?.id ? project.screens.find((s) => s.id === snapScreen.id) : undefined) ??
    project.screens[0]

  const columns = Math.max(1, snapScreen?.cabinetColumns ?? wiringAsset?.columns ?? matchedScreen?.cabinetColumns ?? 12)
  const rows = Math.max(1, snapScreen?.cabinetRows ?? wiringAsset?.rows ?? matchedScreen?.cabinetRows ?? 6)
  const cabW = snapScreen?.cabinetWidthM ?? wiringAsset?.cabinetWidthM ?? matchedScreen?.cabinetWidthM ?? 0.5
  const cabH = snapScreen?.cabinetHeightM ?? wiringAsset?.cabinetHeightM ?? matchedScreen?.cabinetHeightM ?? 0.5
  const widthM = snapScreen?.widthM ?? wiringAsset?.widthM ?? matchedScreen?.widthM ?? Number((columns * cabW).toFixed(2))
  const heightM = snapScreen?.heightM ?? wiringAsset?.heightM ?? matchedScreen?.heightM ?? Number((rows * cabH).toFixed(2))

  const baseSettings = matchedScreen && project.pixelMaps[matchedScreen.id]
    ? project.pixelMaps[matchedScreen.id]
    : buildFallbackScreenSettings(matchedScreen ?? snapScreen)
  const settings: PixelMapSettings = wiringAsset?.snapshot?.settings
    ? { ...baseSettings, ...wiringAsset.snapshot.settings }
    : baseSettings

  const cabPxW = Math.max(
    1,
    snapScreen?.cabinetPixelWidth ??
      wiringAsset?.cabinetPixelWidth ??
      matchedScreen?.cabinetPixelWidth ??
      settings.cabinetPixelWidth ??
      128,
  )
  const cabPxH = Math.max(
    1,
    snapScreen?.cabinetPixelHeight ??
      wiringAsset?.cabinetPixelHeight ??
      matchedScreen?.cabinetPixelHeight ??
      settings.cabinetPixelHeight ??
      128,
  )

  const disabledCount = (wiringAsset?.disabledPanels ?? settings.disabledPanels ?? []).length
  const totalPanels = Math.max(1, columns * rows - disabledCount)
  const widthPixels = wiringAsset?.widthPx ?? columns * cabPxW
  const heightPixels = wiringAsset?.heightPx ?? rows * cabPxH

  const procProfile =
    findProcessorProfileByModel(settings.processorModel) ??
    getDefaultProcessorProfile()

  const model = settings.processorModel ?? procProfile.model
  const confidence = settings.processorConfidence ?? procProfile.reviewState
  const maximumPixels = settings.processorMaximumPixels ?? procProfile.maximumPixels
  const maximumPixelsPerPort = settings.processorMaximumPixelsPerPort ?? procProfile.maximumPixelsPerPort
  const outputPorts = Math.max(1, settings.processorOutputPorts ?? settings.dataPorts ?? procProfile.outputPorts)
  const sparePorts = Math.max(0, settings.processorSparePorts ?? settings.sparePorts ?? 0)
  const refreshRateHz = settings.processorRefreshRateHz ?? 60
  const bitDepth = (settings.processorBitDepth ?? 8) as ColorBitDepth

  const effective = computeEffectiveProcessorSpecs({
    baseMaximumPixels: maximumPixels,
    basePixelsPerPort: maximumPixelsPerPort,
    outputPorts,
    refreshRateHz,
    bitDepth,
  })

  const processorLoad = calculateProcessorLoad({
    widthPixels,
    heightPixels,
    maximumPixels: effective.effectiveMaximumPixels,
    maximumPixelsPerPort: effective.effectivePixelsPerPort,
    outputPorts,
    sparePortsRecommended: sparePorts,
    maxWidthPx: procProfile.maxWidthPx,
    maxHeightPx: procProfile.maxHeightPx,
    minWidthPx: procProfile.minWidthPx,
    minHeightPx: procProfile.minHeightPx,
  })

  const engineering = planPixelMapChains({
    panelCount: totalPanels,
    panelsPerChain: settings.panelsPerChain,
    dataPorts: outputPorts,
    sparePorts,
  })

  const portAssignment = assignChainsToPorts({
    chainsRequired: engineering.chainsRequired,
    dataPorts: outputPorts,
    sparePorts,
  })

  const cablePlan = suggestPixelMapCablePlan({
    chains: portAssignment.assignments.map((a) => ({
      chain: a.chain,
      port: a.port,
      panelCount: settings.panelsPerChain,
      routeLengthM: settings.panelsPerChain * Math.max(0.25, cabW),
    })),
    cableStandardLengthM: settings.cableStandardLengthM,
    serviceLoopM: settings.serviceLoopM,
    powerCablePerPanelM: settings.powerCablePerPanelM,
  })

  const areaM2 = Math.max(0, widthM * heightM)
  const powerLoad = calculateProjectPowerLoad({
    areaM2,
    panelCount: totalPanels,
    profile: {
      basis: settings.powerBasis,
      maximum: settings.powerMaximum,
      typical: settings.powerTypical,
      setCount: 1,
      confidence: settings.powerConfidence,
      voltageV: settings.powerVoltageV,
      designMargin: settings.powerDesignMargin,
    },
  })

  const circuitPlan =
    powerLoad.status === 'planning' && powerLoad.plannedMaximumWatts
      ? planPowerCircuits({
          plannedMaximumWatts: powerLoad.plannedMaximumWatts,
          voltageV: settings.powerVoltageV,
          circuitAmps: settings.circuitAmps ?? 32,
          utilizationLimit: settings.circuitUtilizationLimit ?? 0.8,
        })
      : undefined

  const supportLoad = calculateProjectSupportLoad({
    panelCount: totalPanels,
    profile: {
      panelWeightKg: settings.supportPanelWeightKg,
      additionalStructureWeightKg: settings.supportStructureWeightKg,
      safetyFactor: settings.supportSafetyFactor,
      confidence: settings.supportConfidence,
    },
  })

  return {
    confidence,
    processorModel: model,
    refreshRateHz,
    bitDepth,
    effectiveMaximumPixels: effective.effectiveMaximumPixels,
    effectivePixelsPerPort: effective.effectivePixelsPerPort,
    portSummary: procProfile.portSummary,
    canvasCapacity: procProfile.canvasCapacity,
    minInputPx:
      procProfile.minWidthPx && procProfile.minHeightPx
        ? `${procProfile.minWidthPx}×${procProfile.minHeightPx} px`
        : undefined,
    maximumPixels,
    maximumPixelsPerPort,
    outputPorts,
    sparePorts,
    pixelLoad: processorLoad.totalPixels,
    utilizationPct: Number((processorLoad.utilization * 100).toFixed(1)),
    portsRequired: processorLoad.portsRequired,
    activePorts: processorLoad.portsAvailable,
    processorNotices: processorLoad.notices ?? [],
    processorWarnings: processorLoad.warnings,
    processorNote:
      'Planning check only · confirm processor model, receiving cards, scan mode, bit depth, and manufacturer limits.',

    portPlanStatus: portAssignment.status,
    requiredChains: engineering.chainsRequired,
    availableActivePorts: engineering.availableActivePorts,
    portAssignments: portAssignment.assignments.map((a) => ({ chain: a.chain, port: a.port })),
    portSparePorts: [...portAssignment.sparePorts],
    portPlanWarnings: portAssignment.warnings,
    signalWarnings: portAssignment.status !== 'blocked' ? [...engineering.warnings, ...portAssignment.warnings] : [],

    dataCables: cablePlan.dataCableCount,
    powerCables: cablePlan.powerCableCount,
    dataLengthM: Number(cablePlan.totalDataLengthM.toFixed(1)),
    powerLengthM: Number(cablePlan.powerLengthM.toFixed(1)),
    cableNote:
      'Planning estimate · confirm physical routing and manufacturer cable limits before installation.',

    powerBasisLabel: formatPowerBasisLabel(settings.powerBasis),
    powerMaxW: settings.powerMaximum,
    circuitAmps: settings.circuitAmps ?? 32,
    circuitUtilizationPct: Math.round((settings.circuitUtilizationLimit ?? 0.8) * 100),
    powerStatus: powerLoad.status,
    powerMaximumW: powerLoad.maximumWatts,
    powerTypicalW: powerLoad.typicalWatts ?? null,
    powerPlannedMaxW: powerLoad.plannedMaximumWatts,
    powerCurrentA: powerLoad.maximumCurrentA,
    powerWarnings: powerLoad.warnings,
    powerNote:
      'Planning estimate · electrical design requires verified product data and qualified review.',

    ...(circuitPlan && circuitPlan.status === 'planning'
      ? {
          circuitEstimate: {
            circuitsRequired: circuitPlan.circuitsRequired,
            currentPerCircuitA: Number(circuitPlan.currentPerCircuitA.toFixed(1)),
            basisLabel: `${settings.circuitAmps ?? 32} A @ ${Math.round((settings.circuitUtilizationLimit ?? 0.8) * 100)}%`,
            note:
              circuitPlan.warnings.join(' ') ||
              'Distribute load evenly; verify phase balance, protective devices, cable sizing, and local code with a qualified electrician.',
          },
        }
      : {}),

    supportStatus: supportLoad.status,
    displayWeightKg: Number(supportLoad.displayWeightKg.toFixed(1)),
    designWeightKg: Number(supportLoad.designWeightKg.toFixed(1)),
    supportWarnings: supportLoad.warnings,
    supportNote: 'Planning estimate · not structural approval; verify with a qualified engineer.',
  }
}

export function resolveEngineeringPanelForSlots(
  slots: ScreenVisualSlot[],
  project: ProjectDocument,
  assets: Partial<DocumentProjectAssets> = {},
): WiringEngineeringSnapshot {
  for (const slot of slots) {
    if (slot.sourceType === 'advanced-wiring' && slot.sourceRefId) {
      const match = (assets.advancedScreens ?? []).find((item) => item.id === slot.sourceRefId)
      if (match) return buildWiringEngineeringSnapshotFromProject(project, match)
    }
  }
  for (const slot of slots) {
    if (slot.sourceType === 'sent-pixel-map' && slot.sourceRefId) {
      const match = (assets.sentPixelMaps ?? []).find((item) => item.id === slot.sourceRefId)
      if (match) return buildWiringEngineeringSnapshotFromProject(project, match)
    }
  }
  return buildWiringEngineeringSnapshotFromProject(project)
}

export function createWiringSpecPage(
  project: ProjectDocument,
  wiringItem?: DocumentPixelMapAsset,
  options?: {
    sheetTitleOverride?: string
  },
): ScreenSpecDrawingPage {
  const fallbackPitch = project.screens[0]?.pitchMm
  const slot = wiringItem ? createSlotFromPixelMap(wiringItem, 'advanced-wiring', fallbackPitch) : undefined
  const engineeringPanel = buildWiringEngineeringSnapshotFromProject(project, wiringItem)
  return createScreenSpecPage(slot ? [slot] : [], {
    sheetTitleOverride: options?.sheetTitleOverride ?? (wiringItem ? `${wiringItem.label} — WIRING DIAGRAM` : 'WIRING DIAGRAM'),
    sheetRole: 'wiring',
    fallbackPitchMm: fallbackPitch,
    showEngineeringPanel: true,
    engineeringPanel,
  })
}

export function ensurePackEngineeringPanels(
  pack: ProjectDrawingPack,
  project: ProjectDocument,
  assets: Partial<DocumentProjectAssets> = {},
): ProjectDrawingPack {
  let changed = false
  const nextPages = pack.pages.map((page) => {
    if (page.kind !== 'screen-spec' || !page.showEngineeringPanel || page.engineeringPanel) {
      return page
    }
    changed = true
    return {
      ...page,
      engineeringPanel: resolveEngineeringPanelForSlots(page.slots, project, assets),
    }
  })
  return changed ? { ...pack, pages: nextPages } : pack
}
