import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'

/* global structuredClone */

export const PROCESSOR_PROFILES = [
  {
    id: 'novastar-mctrl4k',
    manufacturer: 'NovaStar',
    model: 'NovaStar MCTRL4K',
    maximumPixels: 8_800_000,
    maximumPixelsPerPort: 650_000,
    outputPorts: 16,
    sparePortsRecommended: 0,
    maxWidthPx: 7680,
    maxHeightPx: 7680,
    minWidthPx: 640,
    minHeightPx: 480,
    reviewState: 'confirmed',
  },
  {
    id: 'novastar-mx40-pro',
    manufacturer: 'NovaStar',
    model: 'NovaStar MX40 Pro',
    maximumPixels: 9_000_000,
    maximumPixelsPerPort: 659_722,
    outputPorts: 20,
    sparePortsRecommended: 0,
    maxWidthPx: 16384,
    maxHeightPx: 16384,
    minWidthPx: 800,
    minHeightPx: 600,
    reviewState: 'confirmed',
  },
  {
    id: 'novastar-vx1000',
    manufacturer: 'NovaStar',
    model: 'NovaStar VX1000',
    maximumPixels: 6_500_000,
    maximumPixelsPerPort: 650_000,
    outputPorts: 10,
    sparePortsRecommended: 0,
    maxWidthPx: 10240,
    maxHeightPx: 8192,
    minWidthPx: 800,
    minHeightPx: 600,
    reviewState: 'confirmed',
  },
  {
    id: 'novastar-vx1000-pro',
    manufacturer: 'NovaStar',
    model: 'NovaStar VX1000 Pro',
    maximumPixels: 6_500_000,
    maximumPixelsPerPort: 650_000,
    outputPorts: 10,
    sparePortsRecommended: 0,
    maxWidthPx: 8192,
    maxHeightPx: 8192,
    minWidthPx: 800,
    minHeightPx: 600,
    reviewState: 'inferred',
  },
  {
    id: 'novastar-mctrl660',
    manufacturer: 'NovaStar',
    model: 'NovaStar MCTRL660',
    maximumPixels: 2_600_000,
    maximumPixelsPerPort: 650_000,
    outputPorts: 4,
    sparePortsRecommended: 0,
    maxWidthPx: 3840,
    maxHeightPx: 2560,
    minWidthPx: 800,
    minHeightPx: 600,
    reviewState: 'confirmed',
  },
  {
    id: 'brompton-tessera-sx40',
    manufacturer: 'Brompton Technology',
    model: 'Brompton Tessera SX40',
    maximumPixels: 9_000_000,
    maximumPixelsPerPort: 525_000,
    outputPorts: 4,
    sparePortsRecommended: 0,
    maxWidthPx: 4096,
    maxHeightPx: 2160,
    reviewState: 'inferred',
  },
  {
    id: 'brompton-tessera-s8',
    manufacturer: 'Brompton Technology',
    model: 'Brompton Tessera S8',
    maximumPixels: 4_500_000,
    maximumPixelsPerPort: 525_000,
    outputPorts: 8,
    sparePortsRecommended: 0,
    maxWidthPx: 4096,
    maxHeightPx: 2160,
    reviewState: 'inferred',
  },
  {
    id: 'brompton-tessera-m2',
    manufacturer: 'Brompton Technology',
    model: 'Brompton Tessera M2',
    maximumPixels: 2_100_000,
    maximumPixelsPerPort: 525_000,
    outputPorts: 4,
    sparePortsRecommended: 0,
    maxWidthPx: 1920,
    maxHeightPx: 1080,
    reviewState: 'confirmed',
  },
  {
    id: 'colorlight-x16e',
    manufacturer: 'Colorlight',
    model: 'Colorlight X16E',
    maximumPixels: 10_480_000,
    maximumPixelsPerPort: 650_000,
    outputPorts: 16,
    sparePortsRecommended: 0,
    maxWidthPx: 16384,
    maxHeightPx: 8192,
    reviewState: 'confirmed',
  },
  {
    id: 'colorlight-s20',
    manufacturer: 'Colorlight',
    model: 'Colorlight S20',
    maximumPixels: 8_850_000,
    maximumPixelsPerPort: 650_000,
    outputPorts: 20,
    sparePortsRecommended: 0,
    maxWidthPx: 8192,
    maxHeightPx: 8192,
    reviewState: 'confirmed',
  },
  {
    id: 'colorlight-x8e',
    manufacturer: 'Colorlight',
    model: 'Colorlight X8E',
    maximumPixels: 5_240_000,
    maximumPixelsPerPort: 650_000,
    outputPorts: 8,
    sparePortsRecommended: 0,
    maxWidthPx: 16384,
    maxHeightPx: 8192,
    reviewState: 'confirmed',
  },
  {
    id: 'colorlight-z6-pro',
    manufacturer: 'Colorlight',
    model: 'Colorlight Z6 Pro',
    maximumPixels: 8_847_360,
    maximumPixelsPerPort: 650_000,
    outputPorts: 16,
    sparePortsRecommended: 0,
    maxWidthPx: 8192,
    maxHeightPx: 4096,
    reviewState: 'confirmed',
  },
  {
    id: 'barco-infinipix-inp100',
    manufacturer: 'Barco',
    model: 'Barco Infinipix Gen2 (INP-100)',
    maximumPixels: 8_847_360,
    maximumPixelsPerPort: 1_105_920,
    outputPorts: 8,
    sparePortsRecommended: 0,
    maxWidthPx: 7680,
    maxHeightPx: 4320,
    reviewState: 'inferred',
  },
  {
    id: 'megapixel-helios',
    manufacturer: 'Megapixel VR',
    model: 'Megapixel VR HELIOS',
    maximumPixels: 35_389_440,
    maximumPixelsPerPort: 8_500_000,
    outputPorts: 8,
    sparePortsRecommended: 0,
    maxWidthPx: 8192,
    maxHeightPx: 4320,
    reviewState: 'inferred',
  },
]

const SKIPPED_DIRS = new Set(['node_modules', '.git', 'dist', 'target', '.venv'])

function isWithinDir(baseDir, targetPath) {
  const base = path.resolve(baseDir)
  const target = path.resolve(targetPath)
  const rel = path.relative(base, target)
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
}

function resolveWithinWorkspace(baseDir, candidate) {
  const resolved = path.isAbsolute(candidate) ? path.resolve(candidate) : path.resolve(baseDir, candidate)
  if (!isWithinDir(baseDir, resolved)) {
    throw new ProjectToolError(
      `Path "${candidate}" resolves outside the allowed workspace directory "${path.resolve(baseDir)}".`,
      { code: -32602 },
    )
  }
  return resolved
}

export class ProjectToolError extends Error {
  constructor(message, options = {}) {
    super(message)
    this.name = 'ProjectToolError'
    this.code = options.code ?? -32000
    this.isInvalidParams = options.code === -32602
  }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function roundNumber(value, decimals = 3) {
  if (!Number.isFinite(value)) return 0
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

function formatNumber(value) {
  return new Intl.NumberFormat('en-US').format(Math.round(value))
}

export function getDefaultProcessorProfile() {
  return PROCESSOR_PROFILES[0]
}

export function findProcessorProfileByModel(model) {
  if (typeof model !== 'string' || !model.trim()) return undefined
  const normalized = model.trim().toLowerCase()
  return PROCESSOR_PROFILES.find(
    (item) => item.model.toLowerCase() === normalized || item.id.toLowerCase() === normalized,
  )
}

export function computeEffectiveProcessorSpecs({
  baseMaximumPixels,
  basePixelsPerPort,
  outputPorts,
  refreshRateHz,
  bitDepth,
}) {
  const hz = Math.max(1, refreshRateHz || 60)
  const rateFactor = 60 / hz
  const bitFactor = bitDepth === 8 ? 1 : 0.5
  if (baseMaximumPixels <= 0 || basePixelsPerPort <= 0 || outputPorts <= 0) {
    return { effectiveMaximumPixels: 0, effectivePixelsPerPort: 0, rateFactor }
  }
  const effectivePixelsPerPort = Math.max(1, Math.floor(basePixelsPerPort * rateFactor * bitFactor))
  const pipelineCap = Math.floor(baseMaximumPixels * Math.min(1, rateFactor))
  const effectiveMaximumPixels = Math.max(1, Math.min(pipelineCap, outputPorts * effectivePixelsPerPort))
  return { effectiveMaximumPixels, effectivePixelsPerPort, rateFactor }
}

function calculateProcessorLoad(input) {
  const totalPixels = input.widthPixels * input.heightPixels
  const warnings = []
  const notices = []
  if (totalPixels <= 0 || input.maximumPixels <= 0 || input.outputPorts <= 0) {
    return {
      status: 'blocked',
      totalPixels,
      utilization: 0,
      portsRequired: 0,
      portsAvailable: 0,
      warnings: [
        'Processor capacity is not configured or contains invalid values; select a verified processor profile or enter manufacturer data before relying on this check.',
      ],
      notices,
    }
  }
  const portCapacity = input.maximumPixelsPerPort ?? input.maximumPixels
  const portsRequired = Math.ceil(totalPixels / portCapacity)
  const portsAvailable = Math.max(0, input.outputPorts - (input.sparePortsRecommended ?? 0))
  const utilization = totalPixels / input.maximumPixels
  if (totalPixels > input.maximumPixels) warnings.push('Screen exceeds the processor pixel capacity.')
  if (portsRequired > portsAvailable) warnings.push('Screen requires more active ports than the processor plan allows.')
  if (input.maxWidthPx && input.widthPixels > input.maxWidthPx) {
    warnings.push(`Screen width (${input.widthPixels} px) exceeds processor maximum width (${input.maxWidthPx} px).`)
  }
  if (input.maxHeightPx && input.heightPixels > input.maxHeightPx) {
    warnings.push(`Screen height (${input.heightPixels} px) exceeds processor maximum height (${input.maxHeightPx} px).`)
  }
  if ((input.minWidthPx && input.widthPixels < input.minWidthPx) || (input.minHeightPx && input.heightPixels < input.minHeightPx)) {
    notices.push(
      `Screen is below native input minimum (${input.minWidthPx ?? 0}×${input.minHeightPx ?? 0} px); use larger input timing or canvas padding when patching.`,
    )
  }
  return {
    status: warnings.length ? 'blocked' : 'planning',
    totalPixels,
    utilization,
    portsRequired,
    portsAvailable,
    warnings,
    notices,
  }
}

function planPixelMapChains(input) {
  const warnings = []
  const spare = input.sparePorts ?? 0
  if (
    input.panelCount <= 0 ||
    input.panelsPerChain <= 0 ||
    input.dataPorts <= 0 ||
    spare < 0 ||
    spare >= input.dataPorts
  ) {
    return {
      chainsRequired: 0,
      activePorts: 0,
      availableActivePorts: 0,
      status: 'blocked',
      warnings: ['Panel, chain, and port inputs must be valid positive values.'],
    }
  }
  const chainsRequired = Math.ceil(input.panelCount / input.panelsPerChain)
  const availableActivePorts = input.dataPorts - spare
  if (chainsRequired > availableActivePorts) {
    warnings.push('Active chain count exceeds available data ports.')
  }
  return {
    chainsRequired,
    activePorts: chainsRequired,
    availableActivePorts,
    status: warnings.length ? 'blocked' : 'planning',
    warnings,
  }
}

function assignChainsToPorts(input) {
  const spareCount = input.sparePorts ?? 0
  const activePorts = input.dataPorts - spareCount
  if (
    input.chainsRequired <= 0 ||
    input.dataPorts <= 0 ||
    spareCount < 0 ||
    spareCount >= input.dataPorts ||
    input.chainsRequired > activePorts
  ) {
    return {
      assignments: [],
      sparePorts: [],
      status: 'blocked',
      warnings: ['Chains cannot be assigned within the available active ports.'],
    }
  }
  const assignments = Array.from({ length: input.chainsRequired }, (_, index) => ({
    chain: index + 1,
    port: index + 1,
  }))
  const sparePorts = Array.from({ length: input.dataPorts - input.chainsRequired }, (_, index) => input.chainsRequired + index + 1)
  return { assignments, sparePorts, status: 'planning', warnings: [] }
}

function calculateProjectPowerLoad(input) {
  const { profile } = input
  const warnings = []
  if (profile.basis === 'unknown' || (profile.confidence !== 'confirmed' && profile.confidence !== 'installer-confirmed')) {
    warnings.push('Power measurement basis or confidence is not confirmed.')
  }
  if (profile.voltageV <= 0 || profile.designMargin < 0) {
    warnings.push('Voltage and design margin must be valid positive values.')
  }
  const quantity =
    profile.basis === 'watts-per-square-metre'
      ? input.areaM2
      : profile.basis === 'watts-per-panel'
        ? input.panelCount
        : profile.basis === 'watts-per-set'
          ? profile.setCount
          : undefined
  if (quantity === undefined || quantity <= 0 || profile.maximum === undefined) {
    warnings.push('Power profile does not contain a compatible quantity and maximum value.')
  }
  if (warnings.length) return { status: 'blocked', warnings }
  const maximumWatts = profile.maximum * quantity
  const typicalWatts = profile.typical === undefined ? undefined : profile.typical * quantity
  const plannedMaximumWatts = Math.round(maximumWatts * (1 + profile.designMargin))
  return {
    status: 'planning',
    maximumWatts,
    typicalWatts,
    plannedMaximumWatts,
    maximumCurrentA: plannedMaximumWatts / profile.voltageV,
    warnings,
  }
}

function calculateProjectSupportLoad(input) {
  const { profile } = input
  const warnings = []
  if (profile.confidence !== 'confirmed' && profile.confidence !== 'installer-confirmed') {
    warnings.push('Support values or confidence are not confirmed.')
  }
  if (
    input.panelCount <= 0 ||
    profile.panelWeightKg < 0 ||
    profile.additionalStructureWeightKg < 0 ||
    profile.safetyFactor < 1
  ) {
    warnings.push('Support dimensions, weights, and safety factor must be valid.')
  }
  const displayWeightKg = input.panelCount * profile.panelWeightKg + profile.additionalStructureWeightKg
  if (warnings.length) {
    return {
      status: 'blocked',
      displayWeightKg,
      designWeightKg: displayWeightKg * Math.max(1, profile.safetyFactor),
      warnings,
    }
  }
  return {
    status: 'planning',
    displayWeightKg,
    designWeightKg: displayWeightKg * profile.safetyFactor,
    warnings,
  }
}

export function normalizeProjectDocument(raw) {
  if (!isPlainObject(raw)) {
    throw new ProjectToolError('Project payload must be a JSON object.')
  }

  let doc = raw
  if ('format' in raw || 'formatVersion' in raw) {
    if (raw.format !== 'pixelmap-studio-project' || raw.formatVersion !== 1 || !isPlainObject(raw.project)) {
      throw new ProjectToolError('This is not a supported PixelMap Studio project file.')
    }
    doc = raw.project
  }

  if (doc.schemaVersion === 1 && isPlainObject(doc.metadata)) {
    return {
      schemaVersion: 1,
      revision: typeof doc.revision === 'number' ? doc.revision : 0,
      metadata: {
        name: typeof doc.metadata.name === 'string' && doc.metadata.name.trim() ? doc.metadata.name : 'Untitled project',
        createdAt: typeof doc.metadata.createdAt === 'string' ? doc.metadata.createdAt : '',
        updatedAt: typeof doc.metadata.updatedAt === 'string' ? doc.metadata.updatedAt : '',
      },
      screens: Array.isArray(doc.screens) ? structuredClone(doc.screens) : [],
      profileSnapshots: Array.isArray(doc.profileSnapshots) ? structuredClone(doc.profileSnapshots) : [],
      sourceEvidence: Array.isArray(doc.sourceEvidence) ? structuredClone(doc.sourceEvidence) : [],
      pixelMaps: isPlainObject(doc.pixelMaps) ? structuredClone(doc.pixelMaps) : {},
      documents: isPlainObject(doc.documents) ? structuredClone(doc.documents) : {},
    }
  }

  if (typeof doc.name === 'string' || Array.isArray(doc.screens)) {
    return {
      schemaVersion: 1,
      revision: typeof doc.revision === 'number' ? doc.revision : 0,
      metadata: {
        name: typeof doc.name === 'string' && doc.name.trim() ? doc.name.trim() : 'Untitled project',
        createdAt: '',
        updatedAt: '',
      },
      screens: Array.isArray(doc.screens) ? structuredClone(doc.screens) : [],
      profileSnapshots: [],
      sourceEvidence: [],
      pixelMaps: isPlainObject(doc.pixelMaps) ? structuredClone(doc.pixelMaps) : {},
      documents: isPlainObject(doc.documents) ? structuredClone(doc.documents) : {},
    }
  }

  throw new ProjectToolError('Input JSON does not match a PixelMap Studio project envelope or ProjectDocument.')
}

export function validateProject(project) {
  const issues = []
  for (const screen of project.screens) {
    if (!(screen.widthM > 0)) {
      issues.push({ code: 'screen.width.invalid', path: 'widthM', message: 'Width must be greater than zero.' })
    }
    if (!(screen.heightM > 0)) {
      issues.push({ code: 'screen.height.invalid', path: 'heightM', message: 'Height must be greater than zero.' })
    }
    if (!(screen.pitchMm > 0)) {
      issues.push({ code: 'screen.pitch.invalid', path: 'pitchMm', message: 'Pixel pitch must be greater than zero.' })
    }
    if (!(screen.cabinetColumns > 0 && screen.cabinetRows > 0)) {
      issues.push({
        code: 'screen.cabinets.invalid',
        path: 'cabinetColumns',
        message: 'Cabinet rows and columns must be greater than zero.',
      })
    }
  }
  return issues
}

function buildFallbackScreenSettings(screen, procProfile = getDefaultProcessorProfile()) {
  return {
    pattern: 'serpentine-row',
    panelsPerChain: 12,
    dataPorts: procProfile.outputPorts,
    sparePorts: procProfile.sparePortsRecommended,
    cableStandardLengthM: 10,
    serviceLoopM: 2,
    powerCablePerPanelM: 1.5,
    powerBasis: 'unknown',
    powerConfidence: 'unverified',
    powerMaximum: 0,
    powerTypical: 0,
    powerVoltageV: 230,
    powerDesignMargin: 0.15,
    circuitAmps: 32,
    circuitUtilizationLimit: 0.8,
    supportPanelWeightKg: 0,
    supportStructureWeightKg: 0,
    supportSafetyFactor: 1.25,
    supportConfidence: 'unverified',
    processorModel: procProfile.model,
    processorMaximumPixels: procProfile.maximumPixels,
    processorMaximumPixelsPerPort: procProfile.maximumPixelsPerPort,
    processorOutputPorts: procProfile.outputPorts,
    processorSparePorts: procProfile.sparePortsRecommended,
    processorConfidence: procProfile.reviewState,
    processorRefreshRateHz: 60,
    processorBitDepth: 8,
    smartTopologyMode: 'auto-port',
    processorZoneSplitMode: 'left-right',
    cabinetPixelWidth: screen?.cabinetPixelWidth ?? 128,
    cabinetPixelHeight: screen?.cabinetPixelHeight ?? 128,
    disabledPanels: [],
  }
}

function buildWallEngineeringReport(project, screen) {
  const storedSettings = project.pixelMaps?.[screen.id]
  const procProfile = findProcessorProfileByModel(storedSettings?.processorModel) ?? getDefaultProcessorProfile()
  const fallbackSettings = buildFallbackScreenSettings(screen, procProfile)
  const settings = storedSettings
    ? { ...fallbackSettings, ...storedSettings }
    : fallbackSettings

  const cabinetColumns = Math.max(0, Number(screen.cabinetColumns) || 0)
  const cabinetRows = Math.max(0, Number(screen.cabinetRows) || 0)
  const totalGridPanels = cabinetColumns * cabinetRows
  const disabledPanels = Array.isArray(settings.disabledPanels) ? settings.disabledPanels : []
  const disabledPanelsCount = Math.min(totalGridPanels, new Set(disabledPanels.map((p) => String(p))).size)
  const activePanels = Math.max(0, totalGridPanels - disabledPanelsCount)
  const calcPanelCount = Math.max(1, activePanels)

  const cabinetPixelWidth = Math.max(1, Number(screen.cabinetPixelWidth ?? settings.cabinetPixelWidth ?? 128) || 128)
  const cabinetPixelHeight = Math.max(1, Number(screen.cabinetPixelHeight ?? settings.cabinetPixelHeight ?? 128) || 128)
  const widthPx = cabinetColumns * cabinetPixelWidth
  const heightPx = cabinetRows * cabinetPixelHeight
  const totalPixels = widthPx * heightPx

  const widthM = Number(screen.widthM) || 0
  const heightM = Number(screen.heightM) || 0
  const areaM2 = roundNumber(Math.max(0, widthM * heightM), 3)
  const pitchMm = Number(screen.pitchMm) || 0

  const processorModel = storedSettings?.processorModel ?? procProfile.model
  const maximumPixels = storedSettings?.processorMaximumPixels ?? procProfile.maximumPixels
  const maximumPixelsPerPort = storedSettings?.processorMaximumPixelsPerPort ?? procProfile.maximumPixelsPerPort
  const outputPorts = Math.max(
    1,
    storedSettings?.processorOutputPorts ?? storedSettings?.dataPorts ?? procProfile.outputPorts,
  )
  const sparePorts = Math.max(
    0,
    storedSettings?.processorSparePorts ?? storedSettings?.sparePorts ?? procProfile.sparePortsRecommended ?? 0,
  )
  const refreshRateHz = settings.processorRefreshRateHz ?? 60
  const bitDepth = settings.processorBitDepth ?? 8

  const effective = computeEffectiveProcessorSpecs({
    baseMaximumPixels: maximumPixels,
    basePixelsPerPort: maximumPixelsPerPort,
    outputPorts,
    refreshRateHz,
    bitDepth,
  })

  const processorLoad = calculateProcessorLoad({
    widthPixels: widthPx,
    heightPixels: heightPx,
    maximumPixels: effective.effectiveMaximumPixels,
    maximumPixelsPerPort: effective.effectivePixelsPerPort,
    outputPorts,
    sparePortsRecommended: sparePorts,
    maxWidthPx: procProfile.maxWidthPx,
    maxHeightPx: procProfile.maxHeightPx,
    minWidthPx: procProfile.minWidthPx,
    minHeightPx: procProfile.minHeightPx,
  })

  const panelsPerChain = settings.panelsPerChain ?? 12
  const engineering = planPixelMapChains({
    panelCount: calcPanelCount,
    panelsPerChain,
    dataPorts: outputPorts,
    sparePorts,
  })
  const portAssignment = assignChainsToPorts({
    chainsRequired: engineering.chainsRequired,
    dataPorts: outputPorts,
    sparePorts,
  })

  const powerLoad = calculateProjectPowerLoad({
    areaM2,
    panelCount: calcPanelCount,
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

  const supportLoad = calculateProjectSupportLoad({
    panelCount: calcPanelCount,
    profile: {
      panelWeightKg: settings.supportPanelWeightKg,
      additionalStructureWeightKg: settings.supportStructureWeightKg,
      safetyFactor: settings.supportSafetyFactor,
      confidence: settings.supportConfidence,
    },
  })

  const activePorts = processorLoad.portsAvailable
  const summary =
    `${screen.name || screen.id}: ${widthM}m × ${heightM}m (${cabinetColumns}×${cabinetRows} cabinets @ P${pitchMm}), ` +
    `${widthPx}×${heightPx} px (${formatNumber(totalPixels)} px), ` +
    `${processorModel} @ ${refreshRateHz} Hz/${bitDepth}-bit (${processorLoad.portsRequired}/${activePorts} ports, port plan ${portAssignment.status}).`

  return {
    summary,
    screenId: screen.id,
    screenName: screen.name,
    geometry: screen.geometry ?? 'rectangular',
    widthM,
    heightM,
    areaM2,
    pitchMm,
    cabinetColumns,
    cabinetRows,
    disabledPanelsCount,
    activePanels,
    cabinetPixelWidth,
    cabinetPixelHeight,
    widthPx,
    heightPx,
    totalPixels,
    processorModel,
    refreshRateHz,
    bitDepth,
    effectiveMaximumPixels: effective.effectiveMaximumPixels,
    effectivePixelsPerPort: effective.effectivePixelsPerPort,
    portsRequired: processorLoad.portsRequired,
    activePorts,
    sparePorts,
    panelsPerChain,
    requiredChains: engineering.chainsRequired,
    portPlanStatus: portAssignment.status,
    utilizationPct: Number((processorLoad.utilization * 100).toFixed(1)),
    processorWarnings: processorLoad.warnings,
    portPlanWarnings: portAssignment.warnings,
    powerBasis: settings.powerBasis,
    powerConfidence: settings.powerConfidence,
    powerMaximum: settings.powerMaximum,
    powerTypical: settings.powerTypical,
    powerVoltageV: settings.powerVoltageV,
    powerDesignMargin: settings.powerDesignMargin,
    powerStatus: powerLoad.status,
    powerMaximumW: powerLoad.maximumWatts ?? null,
    powerTypicalW: powerLoad.typicalWatts ?? null,
    powerPlannedMaxW: powerLoad.plannedMaximumWatts ?? null,
    powerCurrentA: powerLoad.maximumCurrentA !== undefined ? roundNumber(powerLoad.maximumCurrentA, 2) : null,
    supportPanelWeightKg: settings.supportPanelWeightKg,
    supportStructureWeightKg: settings.supportStructureWeightKg,
    supportSafetyFactor: settings.supportSafetyFactor,
    supportConfidence: settings.supportConfidence,
    supportStatus: supportLoad.status,
    displayWeightKg: roundNumber(supportLoad.displayWeightKg, 1),
    designWeightKg: roundNumber(supportLoad.designWeightKg, 1),
    _settings: settings,
  }
}

async function loadProjectFromInput({ projectPath, projectJson }, context = {}) {
  if (projectJson !== undefined) {
    return {
      project: normalizeProjectDocument(projectJson),
      sourceLabel: 'inline projectJson',
    }
  }

  const candidatePath =
    typeof projectPath === 'string' && projectPath.trim()
      ? projectPath.trim()
      : typeof context.defaultProjectPath === 'string' && context.defaultProjectPath.trim()
        ? context.defaultProjectPath.trim()
        : ''

  if (!candidatePath) {
    throw new ProjectToolError(
      'Missing project input. Pass "projectPath" (to an exported .pixl.json file), pass inline "projectJson", or start the server with "--project <path-to-.pixl.json>".',
      { code: -32602 },
    )
  }

  const baseDir = context.workspaceDir || process.cwd()
  const resolvedPath = resolveWithinWorkspace(baseDir, candidatePath)
  let rawText
  try {
    rawText = await readFile(resolvedPath, 'utf8')
  } catch (err) {
    throw new ProjectToolError(
      `Unable to read project file "${resolvedPath}": ${err instanceof Error ? err.message : String(err)}`,
    )
  }

  let parsed
  try {
    parsed = JSON.parse(rawText.replace(/^\uFEFF/, ''))
  } catch {
    throw new ProjectToolError(`Invalid JSON in project file "${resolvedPath}".`)
  }

  return {
    project: normalizeProjectDocument(parsed),
    sourceLabel: resolvedPath,
  }
}

function getDocumentPackReadiness(project) {
  const pack = project.documents?.pack
  if (!isPlainObject(pack)) {
    return {
      hasPack: false,
      pageSize: null,
      totalSheets: 0,
      activeSheets: 0,
      missingTitleBlockFields: ['Company Name', 'Job No', 'Client', 'Venue'],
      fileName: null,
      ready: false,
    }
  }

  const titleBlock = isPlainObject(pack.titleBlock) ? pack.titleBlock : {}
  const missing = []
  if (!String(titleBlock.companyName ?? '').trim()) missing.push('Company Name')
  if (!String(titleBlock.jobNo ?? '').trim()) missing.push('Job No')
  if (!String(titleBlock.client ?? '').trim()) missing.push('Client')
  if (!String(titleBlock.venue ?? '').trim()) missing.push('Venue')

  const pages = Array.isArray(pack.pages) ? pack.pages : []
  const activeSheets = pages.filter((p) => Boolean(p?.enabled)).length
  const fileName = String(titleBlock.fileName ?? '').trim() || null

  return {
    hasPack: true,
    pageSize: typeof pack.pageSize === 'string' ? pack.pageSize : null,
    totalSheets: pages.length,
    activeSheets,
    missingTitleBlockFields: missing,
    fileName,
    ready: missing.length === 0 && activeSheets > 0,
  }
}

function selectScreenFromProject(project, screenId, screenName) {
  if (!project.screens.length) {
    throw new ProjectToolError(`Project "${project.metadata.name}" has 0 defined LED screens.`)
  }
  if (typeof screenId === 'string' && screenId.trim()) {
    const target = screenId.trim()
    const match = project.screens.find((s) => s.id === target)
    if (!match) {
      throw new ProjectToolError(`No LED screen found with id "${target}" in project "${project.metadata.name}".`)
    }
    return match
  }
  if (typeof screenName === 'string' && screenName.trim()) {
    const target = screenName.trim().toLowerCase()
    const match = project.screens.find((s) => String(s.name ?? '').trim().toLowerCase() === target)
    if (!match) {
      throw new ProjectToolError(`No LED screen found with name "${screenName.trim()}" in project "${project.metadata.name}".`)
    }
    return match
  }
  return project.screens[0]
}

export async function listWorkspaceProjects(args = {}, context = {}) {
  const dirArg = typeof args.directory === 'string' && args.directory.trim() ? args.directory.trim() : ''
  const baseDir = context.workspaceDir || process.cwd()
  const rootDir = dirArg ? resolveWithinWorkspace(baseDir, dirArg) : path.resolve(baseDir)

  const projects = []
  const errors = []
  const MAX_VISITED_ENTRIES = 5000
  let visitedEntries = 0

  async function walk(currentDir, depth) {
    let entries
    try {
      entries = await readdir(currentDir, { withFileTypes: true })
    } catch (err) {
      errors.push({ path: currentDir, message: err instanceof Error ? err.message : String(err) })
      return
    }

    for (const entry of entries) {
      if (visitedEntries >= MAX_VISITED_ENTRIES) return
      visitedEntries += 1
      const fullPath = path.join(currentDir, entry.name)
      if (entry.isDirectory()) {
        if (depth >= 2) continue
        if (SKIPPED_DIRS.has(entry.name)) continue
        const rel = path.relative(rootDir, fullPath).replaceAll('\\', '/')
        if (rel === 'src-tauri/target' || rel.startsWith('src-tauri/target/')) continue
        await walk(fullPath, depth + 1)
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.pixl.json')) {
        try {
          const text = await readFile(fullPath, 'utf8')
          const project = normalizeProjectDocument(JSON.parse(text.replace(/^\uFEFF/, '')))
          projects.push({
            filePath: fullPath,
            projectName: project.metadata.name,
            revision: project.revision,
            screenCount: project.screens.length,
            updatedAt: project.metadata.updatedAt,
          })
        } catch (err) {
          errors.push({
            path: fullPath,
            message: err instanceof Error ? err.message : String(err),
          })
        }
      }
    }
  }

  await walk(rootDir, 0)
  projects.sort((a, b) => a.filePath.localeCompare(b.filePath))

  const summary =
    projects.length === 0
      ? `No .pixl.json project files found under "${rootDir}" (depth <= 2). Export a .pixl.json file from PixelMap Studio Home or pass projectPath/projectJson.`
      : `Found ${projects.length} PixelMap project file${projects.length === 1 ? '' : 's'} under "${rootDir}".`

  return {
    summary,
    directory: rootDir,
    count: projects.length,
    projects,
    ...(errors.length ? { errors } : {}),
  }
}

export async function inspectProject(args = {}, context = {}) {
  const { project } = await loadProjectFromInput(args, context)
  const validationIssues = validateProject(project)
  const screens = project.screens.map((screen) => {
    const report = buildWallEngineeringReport(project, screen)
    return {
      id: report.screenId,
      name: report.screenName,
      geometry: report.geometry,
      widthM: report.widthM,
      heightM: report.heightM,
      areaM2: report.areaM2,
      pitchMm: report.pitchMm,
      cabinetColumns: report.cabinetColumns,
      cabinetRows: report.cabinetRows,
      widthPx: report.widthPx,
      heightPx: report.heightPx,
      totalPixels: report.totalPixels,
      processorModel: report.processorModel,
      portsRequired: report.portsRequired,
      activePorts: report.activePorts,
      portPlanStatus: report.portPlanStatus,
    }
  })

  const totalPixels = screens.reduce((sum, s) => sum + s.totalPixels, 0)
  const documentPackReadiness = getDocumentPackReadiness(project)
  const summary =
    `"${project.metadata.name}" (rev ${project.revision}): ${screens.length} screen${screens.length === 1 ? '' : 's'}, ` +
    `${formatNumber(totalPixels)} total pixels, ${validationIssues.length} validation issue${validationIssues.length === 1 ? '' : 's'}.`

  return {
    summary,
    projectName: project.metadata.name,
    revision: project.revision,
    createdAt: project.metadata.createdAt,
    updatedAt: project.metadata.updatedAt,
    screenCount: screens.length,
    screens,
    validationIssues,
    totalPixels,
    documentPackReadiness,
  }
}

export async function inspectLedWall(args = {}, context = {}) {
  const { project } = await loadProjectFromInput(args, context)
  const screen = selectScreenFromProject(project, args.screenId, args.screenName)
  const report = buildWallEngineeringReport(project, screen)
  const { _settings, ...publicReport } = report
  void _settings
  return publicReport
}

const DIFF_SCREEN_FIELDS = [
  'id',
  'name',
  'geometry',
  'widthM',
  'heightM',
  'pitchMm',
  'cabinetColumns',
  'cabinetRows',
  'cabinetPixelWidth',
  'cabinetPixelHeight',
]

const DIFF_PIXELMAP_FIELDS = [
  'pattern',
  'panelsPerChain',
  'dataPorts',
  'sparePorts',
  'disabledPanels',
  'processorModel',
  'processorRefreshRateHz',
  'processorBitDepth',
  'powerMaximum',
  'powerBasis',
  'supportPanelWeightKg',
  'smartTopologyMode',
]

function valuesEqual(a, b) {
  if (a === b) return true
  if (a === null || b === null || a === undefined || b === undefined) {
    return (a ?? null) === (b ?? null)
  }
  if (typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a)) {
    return a.length === b.length && a.every((item, index) => valuesEqual(item, b[index]))
  }
  const aKeys = Object.keys(a)
  const bKeys = Object.keys(b)
  if (aKeys.length !== bKeys.length) return false
  return aKeys.every((key) => Object.prototype.hasOwnProperty.call(b, key) && valuesEqual(a[key], b[key]))
}

function diffPixelMapObjects(leftSettings, rightSettings) {
  const changes = []
  for (const field of DIFF_PIXELMAP_FIELDS) {
    const before = leftSettings?.[field]
    const after = rightSettings?.[field]
    if (!valuesEqual(before, after)) {
      changes.push({ field, before: before ?? null, after: after ?? null })
    }
  }
  return changes
}

function diffDocumentPack(leftProject, rightProject) {
  const leftPack = isPlainObject(leftProject.documents?.pack) ? leftProject.documents.pack : null
  const rightPack = isPlainObject(rightProject.documents?.pack) ? rightProject.documents.pack : null

  if (!leftPack && !rightPack) {
    return {
      changed: false,
      titleBlockChanges: [],
      activeSheetChanges: { added: [], removed: [], modified: [] },
    }
  }

  const leftTb = isPlainObject(leftPack?.titleBlock) ? leftPack.titleBlock : {}
  const rightTb = isPlainObject(rightPack?.titleBlock) ? rightPack.titleBlock : {}
  const tbKeys = new Set([...Object.keys(leftTb), ...Object.keys(rightTb)])
  const titleBlockChanges = []
  for (const field of [...tbKeys].sort()) {
    if (!valuesEqual(leftTb[field], rightTb[field])) {
      titleBlockChanges.push({ field, before: leftTb[field] ?? null, after: rightTb[field] ?? null })
    }
  }

  const leftPages = Array.isArray(leftPack?.pages) ? leftPack.pages : []
  const rightPages = Array.isArray(rightPack?.pages) ? rightPack.pages : []
  const leftActive = leftPages.filter((p) => p?.enabled).map((p) => ({
    id: String(p.id ?? ''),
    label: String(p.sheetTitleOverride || p.kind || p.id || ''),
    kind: p.kind,
  }))
  const rightActive = rightPages.filter((p) => p?.enabled).map((p) => ({
    id: String(p.id ?? ''),
    label: String(p.sheetTitleOverride || p.kind || p.id || ''),
    kind: p.kind,
  }))

  const leftMap = new Map(leftActive.map((p) => [p.id, p]))
  const rightMap = new Map(rightActive.map((p) => [p.id, p]))

  const added = []
  const removed = []
  const modified = []

  for (const [id, item] of rightMap.entries()) {
    if (!leftMap.has(id)) {
      added.push(item.label || id)
    } else if (!valuesEqual(leftMap.get(id), item)) {
      modified.push(item.label || id)
    }
  }
  for (const [id, item] of leftMap.entries()) {
    if (!rightMap.has(id)) {
      removed.push(item.label || id)
    }
  }

  const pageSizeChanged = (leftPack?.pageSize ?? null) !== (rightPack?.pageSize ?? null)
  const changed =
    Boolean(leftPack) !== Boolean(rightPack) ||
    pageSizeChanged ||
    titleBlockChanges.length > 0 ||
    added.length > 0 ||
    removed.length > 0 ||
    modified.length > 0

  return {
    changed,
    ...(pageSizeChanged ? { pageSize: { before: leftPack?.pageSize ?? null, after: rightPack?.pageSize ?? null } } : {}),
    activeSheets: { before: leftActive.length, after: rightActive.length },
    titleBlockChanges,
    activeSheetChanges: { added, removed, modified },
  }
}

export async function diffProjects(args = {}, context = {}) {
  const hasLeft = args.leftProject !== undefined || (typeof args.leftPath === 'string' && args.leftPath.trim())
  const hasRight = args.rightProject !== undefined || (typeof args.rightPath === 'string' && args.rightPath.trim())
  if (!hasLeft || !hasRight) {
    throw new ProjectToolError(
      'diff_projects requires both a left project (leftPath or leftProject) and a right project (rightPath or rightProject).',
      { code: -32602 },
    )
  }

  const { project: left } = await loadProjectFromInput(
    { projectPath: args.leftPath, projectJson: args.leftProject },
    context,
  )
  const { project: right } = await loadProjectFromInput(
    { projectPath: args.rightPath, projectJson: args.rightProject },
    context,
  )

  const metadataChanges = {}
  if (left.metadata.name !== right.metadata.name) {
    metadataChanges.name = { before: left.metadata.name, after: right.metadata.name }
  }
  if (left.revision !== right.revision) {
    metadataChanges.revision = { before: left.revision, after: right.revision }
  }
  if (left.metadata.updatedAt !== right.metadata.updatedAt) {
    metadataChanges.updatedAt = { before: left.metadata.updatedAt, after: right.metadata.updatedAt }
  }

  const leftScreens = new Map(left.screens.map((s) => [s.id, s]))
  const rightScreens = new Map(right.screens.map((s) => [s.id, s]))

  const added = []
  const removed = []
  const modified = []

  for (const screen of right.screens) {
    if (!leftScreens.has(screen.id)) {
      added.push({
        id: screen.id,
        name: screen.name,
        geometry: screen.geometry,
        widthM: screen.widthM,
        heightM: screen.heightM,
        pitchMm: screen.pitchMm,
        cabinetColumns: screen.cabinetColumns,
        cabinetRows: screen.cabinetRows,
      })
    } else {
      const prev = leftScreens.get(screen.id)
      const changes = []
      for (const field of DIFF_SCREEN_FIELDS) {
        if (!valuesEqual(prev[field], screen[field])) {
          changes.push({ field, before: prev[field] ?? null, after: screen[field] ?? null })
        }
      }
      if (changes.length) {
        modified.push({ id: screen.id, name: screen.name, changes })
      }
    }
  }

  for (const screen of left.screens) {
    if (!rightScreens.has(screen.id)) {
      removed.push({
        id: screen.id,
        name: screen.name,
        geometry: screen.geometry,
        widthM: screen.widthM,
        heightM: screen.heightM,
        pitchMm: screen.pitchMm,
        cabinetColumns: screen.cabinetColumns,
        cabinetRows: screen.cabinetRows,
      })
    }
  }

  const allScreenIds = new Set([
    ...Object.keys(left.pixelMaps ?? {}),
    ...Object.keys(right.pixelMaps ?? {}),
  ])
  const pixelMapDeltas = []
  for (const screenId of [...allScreenIds].sort()) {
    const before = left.pixelMaps?.[screenId]
    const after = right.pixelMaps?.[screenId]
    if (!before && after) {
      pixelMapDeltas.push({
        screenId,
        screenName: rightScreens.get(screenId)?.name ?? screenId,
        status: 'added',
        changes: diffPixelMapObjects({}, after),
      })
    } else if (before && !after) {
      pixelMapDeltas.push({
        screenId,
        screenName: leftScreens.get(screenId)?.name ?? screenId,
        status: 'removed',
        changes: diffPixelMapObjects(before, {}),
      })
    } else if (before && after) {
      const changes = diffPixelMapObjects(before, after)
      if (changes.length) {
        pixelMapDeltas.push({
          screenId,
          screenName: rightScreens.get(screenId)?.name ?? leftScreens.get(screenId)?.name ?? screenId,
          status: 'modified',
          changes,
        })
      }
    }
  }

  const documentPack = diffDocumentPack(left, right)

  const hasChanges =
    Object.keys(metadataChanges).length > 0 ||
    added.length > 0 ||
    removed.length > 0 ||
    modified.length > 0 ||
    pixelMapDeltas.length > 0 ||
    documentPack.changed

  const summary = hasChanges
    ? `Diff "${left.metadata.name}" (rev ${left.revision}) vs "${right.metadata.name}" (rev ${right.revision}): ` +
      `+${added.length} added, -${removed.length} removed, ${modified.length} modified screen(s), ` +
      `${pixelMapDeltas.length} pixelMap delta(s)${documentPack.changed ? ', document pack updated' : ''}.`
    : `No differences detected between "${left.metadata.name}" (rev ${left.revision}) and "${right.metadata.name}" (rev ${right.revision}).`

  return {
    summary,
    metadata: {
      left: { name: left.metadata.name, revision: left.revision, updatedAt: left.metadata.updatedAt },
      right: { name: right.metadata.name, revision: right.revision, updatedAt: right.metadata.updatedAt },
      changed: metadataChanges,
    },
    screens: { added, removed, modified },
    pixelMaps: pixelMapDeltas,
    documentPack,
  }
}

export async function diffLedWalls(args = {}, context = {}) {
  const { project: leftProject } = await loadProjectFromInput(
    { projectPath: args.projectPath, projectJson: args.projectJson },
    context,
  )

  const hasCompareProject =
    args.compareProjectJson !== undefined ||
    (typeof args.compareProjectPath === 'string' && args.compareProjectPath.trim().length > 0)

  let leftScreen
  let rightScreen
  let rightProject

  if (hasCompareProject) {
    const loadedCompare = await loadProjectFromInput(
      { projectPath: args.compareProjectPath, projectJson: args.compareProjectJson },
      context,
    )
    rightProject = loadedCompare.project
    leftScreen = selectScreenFromProject(leftProject, args.leftScreenId)
    if (typeof args.rightScreenId === 'string' && args.rightScreenId.trim()) {
      rightScreen = selectScreenFromProject(rightProject, args.rightScreenId)
    } else {
      rightScreen =
        rightProject.screens.find((s) => s.id === leftScreen.id) ??
        rightProject.screens.find(
          (s) => String(s.name ?? '').trim().toLowerCase() === String(leftScreen.name ?? '').trim().toLowerCase(),
        ) ??
        selectScreenFromProject(rightProject)
    }
  } else {
    rightProject = leftProject
    if (leftProject.screens.length < 2 && !args.leftScreenId && !args.rightScreenId) {
      throw new ProjectToolError(
        'diff_led_walls needs at least two screens in one project, or provide compareProjectPath/compareProjectJson.',
        { code: -32602 },
      )
    }
    leftScreen = selectScreenFromProject(leftProject, args.leftScreenId)
    if (typeof args.rightScreenId === 'string' && args.rightScreenId.trim()) {
      rightScreen = selectScreenFromProject(leftProject, args.rightScreenId)
    } else {
      const candidate = leftProject.screens.find((s) => s.id !== leftScreen.id)
      if (!candidate) {
        throw new ProjectToolError(
          'diff_led_walls requires a second screen (pass rightScreenId or compareProjectPath/compareProjectJson).',
          { code: -32602 },
        )
      }
      rightScreen = candidate
    }
  }

  const leftReport = buildWallEngineeringReport(leftProject, leftScreen)
  const rightReport = buildWallEngineeringReport(rightProject, rightScreen)

  const { _settings: leftSettings, ...leftPublic } = leftReport
  const { _settings: rightSettings, ...rightPublic } = rightReport

  const deltas = {
    deltaWidthM: roundNumber(rightPublic.widthM - leftPublic.widthM, 3),
    deltaHeightM: roundNumber(rightPublic.heightM - leftPublic.heightM, 3),
    deltaAreaM2: roundNumber(rightPublic.areaM2 - leftPublic.areaM2, 3),
    deltaPixels: rightPublic.totalPixels - leftPublic.totalPixels,
    deltaPanels: rightPublic.activePanels - leftPublic.activePanels,
    deltaPortsRequired: rightPublic.portsRequired - leftPublic.portsRequired,
    deltaPowerMaximum: roundNumber((rightPublic.powerMaximum ?? 0) - (leftPublic.powerMaximum ?? 0), 2),
    deltaPanelWeightKg: roundNumber(
      (rightPublic.supportPanelWeightKg ?? 0) - (leftPublic.supportPanelWeightKg ?? 0),
      2,
    ),
  }

  const pixelMapChanges = diffPixelMapObjects(leftSettings, rightSettings)
  const sign = (n) => (n > 0 ? `+${n}` : `${n}`)
  const summary =
    `Wall diff "${leftPublic.screenName}" -> "${rightPublic.screenName}": ` +
    `area ${sign(deltas.deltaAreaM2)} m², pixels ${sign(deltas.deltaPixels)}, ` +
    `panels ${sign(deltas.deltaPanels)}, ports ${sign(deltas.deltaPortsRequired)}, ` +
    `panel weight ${sign(deltas.deltaPanelWeightKg)} kg.`

  return {
    summary,
    left: leftPublic,
    right: rightPublic,
    deltas,
    pixelMapChanges,
  }
}

export const PROJECT_TOOL_DEFINITIONS = [
  {
    name: 'list_workspace_projects',
    title: 'List Workspace Projects',
    description:
      'Scans a local workspace directory (bounded depth <= 2) for exported PixelMap Studio .pixl.json project files.',
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        directory: {
          type: 'string',
          description: 'Optional directory path to scan. Defaults to the server workspace directory.',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'inspect_project',
    title: 'Inspect PixelMap Project',
    description:
      'Parses a PixelMap Studio .pixl.json file or ProjectDocument JSON and returns screens, pixel totals, validation issues, and document pack readiness.',
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        projectPath: {
          type: 'string',
          description: 'Path to an exported .pixl.json file.',
        },
        projectJson: {
          type: 'object',
          description: 'Inline PixelMap Studio project envelope or ProjectDocument JSON object.',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'inspect_led_wall',
    title: 'Inspect LED Wall Engineering',
    description:
      'Computes detailed LED wall dimensions, cabinet grid, pixel resolution, processor/port budget at active Hz/bit depth, and power/rigging summary.',
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        projectPath: {
          type: 'string',
          description: 'Path to an exported .pixl.json file.',
        },
        projectJson: {
          type: 'object',
          description: 'Inline PixelMap Studio project envelope or ProjectDocument JSON object.',
        },
        screenId: {
          type: 'string',
          description: 'Optional screen ID to inspect. Defaults to the first screen.',
        },
        screenName: {
          type: 'string',
          description: 'Optional screen name (case-insensitive) to inspect if screenId is omitted.',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'diff_projects',
    title: 'Diff Two PixelMap Projects',
    description:
      'Compares two PixelMap Studio projects across metadata, added/removed/modified screens, pixelMaps settings, and document pack sheets/title block.',
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        leftPath: { type: 'string', description: 'Path to the baseline/left .pixl.json file.' },
        rightPath: { type: 'string', description: 'Path to the target/right .pixl.json file.' },
        leftProject: { type: 'object', description: 'Inline baseline/left project JSON.' },
        rightProject: { type: 'object', description: 'Inline target/right project JSON.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'diff_led_walls',
    title: 'Diff Two LED Walls',
    description:
      'Compares two LED walls (either two screens in one project or across two project revisions) with numeric engineering and pixelMaps setting deltas.',
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        projectPath: { type: 'string', description: 'Path to the primary/left .pixl.json file.' },
        projectJson: { type: 'object', description: 'Inline primary/left project JSON.' },
        leftScreenId: { type: 'string', description: 'Screen ID in the primary project (defaults to first screen).' },
        rightScreenId: { type: 'string', description: 'Second screen ID (defaults to second screen or matched screen in compare project).' },
        compareProjectPath: { type: 'string', description: 'Optional second .pixl.json file for cross-revision wall comparison.' },
        compareProjectJson: { type: 'object', description: 'Optional inline second project JSON.' },
      },
      additionalProperties: false,
    },
  },
]

const TOOL_HANDLERS = {
  list_workspace_projects: listWorkspaceProjects,
  inspect_project: inspectProject,
  inspect_led_wall: inspectLedWall,
  diff_projects: diffProjects,
  diff_led_walls: diffLedWalls,
}

export async function callProjectTool(name, args = {}, context = {}) {
  const handler = TOOL_HANDLERS[name]
  if (!handler) {
    throw new ProjectToolError(`Unknown MCP tool "${name}".`, { code: -32602 })
  }
  if (args !== undefined && !isPlainObject(args)) {
    throw new ProjectToolError('Tool arguments must be a JSON object.', { code: -32602 })
  }
  return handler(args ?? {}, context)
}
