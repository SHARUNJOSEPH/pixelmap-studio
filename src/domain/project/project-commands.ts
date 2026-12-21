import type { ProjectDrawingPack } from '../documents/drawing-pack'

export type ScreenGeometry = 'rectangular' | 'xl' | 'flexible' | 'spherical' | 'custom'

export type ProjectScreen = {
  id: string
  name: string
  geometry: ScreenGeometry
  widthM: number
  heightM: number
  pitchMm: number
  cabinetColumns: number
  cabinetRows: number
  cabinetWidthM?: number
  cabinetHeightM?: number
  cabinetPixelWidth?: number
  cabinetPixelHeight?: number
  roundingMode?: 'round-up' | 'exact' | 'manual'
  manualCabinetColumns?: number
  manualCabinetRows?: number
}

export type MergedPanelSpan = { col: number; row: number; colSpan: 1 | 2; rowSpan: 1 | 2 }

export type PixelMapSettings = { pattern: 'row-major' | 'serpentine-row'; disabledPanels: string[]; mergedPanels?: MergedPanelSpan[]; panelsPerChain: number; dataPorts: number; sparePorts: number; cableStandardLengthM: number; serviceLoopM: number; powerCablePerPanelM: number; powerBasis: 'watts-per-square-metre' | 'watts-per-panel' | 'watts-per-set' | 'unknown'; powerConfidence: 'confirmed' | 'inferred' | 'unverified' | 'installer-confirmed'; powerMaximum: number; powerTypical: number; powerVoltageV: number; powerDesignMargin: number; supportPanelWeightKg: number; supportStructureWeightKg: number; supportSafetyFactor: number; supportConfidence: 'confirmed' | 'inferred' | 'unverified' | 'installer-confirmed'; circuitAmps?: number; circuitUtilizationLimit?: number; cabinetPixelWidth?: number; cabinetPixelHeight?: number; processorModel?: string; processorMaximumPixels?: number; processorMaximumPixelsPerPort?: number; processorOutputPorts?: number; processorSparePorts?: number; processorConfidence?: 'confirmed' | 'inferred' | 'unverified' | 'installer-confirmed'; processorRefreshRateHz?: number; processorBitDepth?: 8 | 10 | 12; smartTopologyMode?: 'auto-port' | 'row-per-port' | 'panels-per-chain' | 'custom-port'; processorZoneSplitMode?: 'left-right' | 'top-bottom' | 'sequential' }

export type ProjectDocument = {
  schemaVersion: 1
  revision: number
  metadata: { name: string; createdAt: string; updatedAt: string }
  screens: ProjectScreen[]
  profileSnapshots: unknown[]
  sourceEvidence: unknown[]
  pixelMaps: Record<string, PixelMapSettings>
  documents?: {
    report?: { title: string; summary: string; notes: string }
    pack?: ProjectDrawingPack
  }
}

export type ProjectCommand = { type: 'project/add-screen'; screen: ProjectScreen }

export type ProjectValidationIssue = {
  code: string
  path: string
  message: string
}

export function createEmptyProject(name: string, now = new Date().toISOString()): ProjectDocument {
  return {
    schemaVersion: 1,
    revision: 0,
    metadata: { name, createdAt: now, updatedAt: now },
    screens: [],
    profileSnapshots: [],
    sourceEvidence: [],
    pixelMaps: {},
    documents: {},
  }
}

export function addProfileSnapshot(source: ProjectDocument, profile: HardwareProfile, updatedAt = new Date().toISOString()): ProjectDocument {
  const next = structuredClone(source)
  next.profileSnapshots.push(createProfileSnapshot(profile))
  next.sourceEvidence.push(...structuredClone(profile.evidence as SourceEvidence[]))
  next.revision += 1
  next.metadata.updatedAt = updatedAt
  return next
}

export function updateProjectPixelMap(source: ProjectDocument, screenId: string, settings: PixelMapSettings, updatedAt = new Date().toISOString()): ProjectDocument {
  const next = structuredClone(source)
  next.pixelMaps[screenId] = structuredClone(settings)
  next.revision += 1
  next.metadata.updatedAt = updatedAt
  return next
}

export function applyCommand(source: ProjectDocument, command: ProjectCommand, updatedAt = new Date().toISOString()): ProjectDocument {
  const next: ProjectDocument = structuredClone(source)
  if (command.type === 'project/add-screen') next.screens.push(structuredClone(command.screen))
  next.revision += 1
  next.metadata.updatedAt = updatedAt
  return next
}

export function upsertProjectScreen(source: ProjectDocument, screen: ProjectScreen, updatedAt = new Date().toISOString()): ProjectDocument {
  const index = source.screens.findIndex((existing) => existing.id === screen.id)
  if (index === -1) return applyCommand(source, { type: 'project/add-screen', screen }, updatedAt)
  const next = structuredClone(source)
  next.screens[index] = structuredClone(screen)
  next.revision += 1
  next.metadata.updatedAt = updatedAt
  return next
}

export function validateProject(project: ProjectDocument): ProjectValidationIssue[] {
  const issues: ProjectValidationIssue[] = []
  for (const screen of project.screens) {
    if (!(screen.widthM > 0)) issues.push({ code: 'screen.width.invalid', path: 'widthM', message: 'Width must be greater than zero.' })
    if (!(screen.heightM > 0)) issues.push({ code: 'screen.height.invalid', path: 'heightM', message: 'Height must be greater than zero.' })
    if (!(screen.pitchMm > 0)) issues.push({ code: 'screen.pitch.invalid', path: 'pitchMm', message: 'Pixel pitch must be greater than zero.' })
    if (!(screen.cabinetColumns > 0 && screen.cabinetRows > 0)) issues.push({ code: 'screen.cabinets.invalid', path: 'cabinetColumns', message: 'Cabinet rows and columns must be greater than zero.' })
  }
  return issues
}

export function serializeProject(project: ProjectDocument): string {
  return JSON.stringify(project)
}

export function migrateProject(input: unknown): ProjectDocument {
  const value = input as { schemaVersion?: number; name?: string; metadata?: ProjectDocument['metadata']; screens?: ProjectScreen[] }
  if (value.schemaVersion === 1 && value.metadata) return structuredClone(value as ProjectDocument)
  const name = value.name?.trim() || 'Untitled project'
  const project = createEmptyProject(name)
  project.screens = Array.isArray(value.screens) ? structuredClone(value.screens) : []
  return project
}
import type { HardwareProfile, SourceEvidence } from '../led/profile-types'
import { createProfileSnapshot } from '../led/profile-confidence'
