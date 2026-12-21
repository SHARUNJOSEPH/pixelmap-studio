import { addProfileSnapshot, createEmptyProject, type PixelMapSettings, type ProjectDocument, type ProjectScreen, updateProjectPixelMap, upsertProjectScreen } from '../../domain/project/project-commands'
import type { HardwareProfile } from '../../domain/led/profile-types'
import type { ProjectReport } from '../../domain/documents/project-document'
import type { ProjectDrawingPack } from '../../domain/documents/drawing-pack'
import { updateProjectDrawingPack, updateProjectReport } from '../../domain/documents/project-document'
import { createRecentProject } from './recent-projects'
import { sortRecentProjects, type RecentProject } from './recent-projects'
import type { ProjectStorage } from './indexeddb-storage'
import type { ProjectFileRecord } from './project-storage'
import { createDraftRecord, recentProjectFromFile, resolveRecoveryConflict, type ProjectDraftRecord, type RecoveryAction } from './project-storage'

export type ProjectCreationResult = { projectId: string; project: ProjectDocument }

export async function createProject(storage: ProjectStorage, requestedName: string, projectId: string, savedAt: string): Promise<ProjectCreationResult> {
  const name = requestedName.trim() || 'Untitled LED project'
  const project = createEmptyProject(name, savedAt)
  const file: ProjectFileRecord = { kind: 'file', projectId, savedAt, project: structuredClone(project) }
  await storage.saveFile(file)
  await storage.saveRecent(createRecentProject(projectId, project, savedAt))
  return { projectId, project }
}

export async function loadRecentProjects(storage: ProjectStorage): Promise<RecentProject[]> {
  const recent = await storage.listRecent()
  if (recent.length > 0) return sortRecentProjects(recent)
  // A navigation immediately after an IndexedDB write can expose the new document
  // before the browser has completed the durable index transaction. Retry only the
  // empty result so ordinary Home startup remains a single fast read.
  await new Promise((resolve) => setTimeout(resolve, 25))
  const retried = await storage.listRecent()
  if (retried.length > 0) return sortRecentProjects(retried)
  try {
    const raw = globalThis.localStorage?.getItem('pixelmap-studio.recent.v1')
    if (raw) {
      const mirrored = JSON.parse(raw) as RecentProject[]
      if (Array.isArray(mirrored) && mirrored.length > 0) return sortRecentProjects(mirrored)
    }
  } catch { /* local storage is an optional recovery source */ }
  // Recover the compact index from durable project files if an older build or an
  // interrupted write left the recent index empty.
  return sortRecentProjects((await storage.listFiles()).map(recentProjectFromFile))
}

export async function saveProjectScreen(storage: ProjectStorage, projectId: string, source: ProjectDocument, screen: ProjectScreen, savedAt: string): Promise<ProjectDocument> {
  const project = upsertProjectScreen(source, screen, savedAt)
  const existingSettings = project.pixelMaps[screen.id]
  if (screen.cabinetPixelWidth && screen.cabinetPixelHeight) {
    project.pixelMaps[screen.id] = { ...(existingSettings ?? { pattern: 'row-major', disabledPanels: [], panelsPerChain: 12, dataPorts: 8, sparePorts: 1, cableStandardLengthM: 10, serviceLoopM: 0.5, powerCablePerPanelM: 0.8, powerBasis: 'unknown', powerConfidence: 'unverified', powerMaximum: 0, powerTypical: 0, powerVoltageV: 230, powerDesignMargin: 0.2, supportPanelWeightKg: 0, supportStructureWeightKg: 0, supportSafetyFactor: 1.5, supportConfidence: 'unverified' }), cabinetPixelWidth: screen.cabinetPixelWidth, cabinetPixelHeight: screen.cabinetPixelHeight }
  } else if (!existingSettings) {
    project.pixelMaps[screen.id] = { pattern: 'row-major', disabledPanels: [], panelsPerChain: 12, dataPorts: 8, sparePorts: 1, cableStandardLengthM: 10, serviceLoopM: 0.5, powerCablePerPanelM: 0.8, powerBasis: 'unknown', powerConfidence: 'unverified', powerMaximum: 0, powerTypical: 0, powerVoltageV: 230, powerDesignMargin: 0.2, supportPanelWeightKg: 0, supportStructureWeightKg: 0, supportSafetyFactor: 1.5, supportConfidence: 'unverified', cabinetPixelWidth: 128, cabinetPixelHeight: 128 }
  }
  await storage.saveFile({ kind: 'file', projectId, savedAt, project: structuredClone(project) })
  await storage.saveRecent(createRecentProject(projectId, project, savedAt))
  return project
}

export async function saveProjectDocument(storage: ProjectStorage, projectId: string, project: ProjectDocument, savedAt: string): Promise<ProjectDocument> {
  const savedProject = structuredClone(project)
  savedProject.metadata.updatedAt = savedAt
  await storage.saveFile({ kind: 'file', projectId, savedAt, project: structuredClone(savedProject) })
  await storage.saveRecent(createRecentProject(projectId, savedProject, savedAt))
  return savedProject
}

export async function openProject(storage: ProjectStorage, projectId: string): Promise<ProjectDocument | undefined> {
  const file = await storage.getFile(projectId)
  return file ? structuredClone(file.project) : undefined
}

export type ProjectRecovery = { projectId: string; file: ProjectFileRecord; draft: ProjectDraftRecord; action: RecoveryAction }

export async function getProjectRecovery(storage: ProjectStorage, projectId: string): Promise<ProjectRecovery | undefined> {
  const [file, draft] = await Promise.all([storage.getFile(projectId), storage.getDraft(projectId)])
  if (!file || !draft || draft.status !== 'pending') return undefined
  const action = resolveRecoveryConflict(file, draft).action
  return action === 'none' || action === 'use-file' ? undefined : { projectId, file, draft, action }
}

export async function restoreProjectDraft(storage: ProjectStorage, recovery: ProjectRecovery, savedAt: string): Promise<ProjectDocument> {
  const project = structuredClone(recovery.draft.project)
  project.metadata.updatedAt = savedAt
  await storage.saveFile({ kind: 'file', projectId: recovery.projectId, savedAt, project })
  await storage.saveRecent(createRecentProject(recovery.projectId, project, savedAt))
  await storage.deleteDraft(recovery.projectId)
  return project
}

export async function discardProjectDraft(storage: ProjectStorage, projectId: string): Promise<void> {
  await storage.deleteDraft(projectId)
}

export async function deleteProject(storage: ProjectStorage, projectId: string): Promise<void> {
  await Promise.all([
    storage.deleteDraft(projectId),
    storage.deleteFile(projectId),
    storage.deleteRecent(projectId),
  ])
}

export async function saveProjectDraft(storage: ProjectStorage, projectId: string, project: ProjectDocument, savedAt: string, baseRevision = project.revision): Promise<void> {
  await storage.saveDraft(createDraftRecord(projectId, project, savedAt, baseRevision))
}

export async function saveProjectPixelMap(storage: ProjectStorage, projectId: string, source: ProjectDocument, screenId: string, settings: PixelMapSettings, savedAt: string): Promise<ProjectDocument> {
  const project = updateProjectPixelMap(source, screenId, settings, savedAt)
  await storage.saveFile({ kind: 'file', projectId, savedAt, project: structuredClone(project) })
  await storage.saveRecent(createRecentProject(projectId, project, savedAt))
  return project
}

export async function saveProjectProfileSnapshot(storage: ProjectStorage, projectId: string, source: ProjectDocument, profile: HardwareProfile, savedAt: string): Promise<ProjectDocument> {
  const project = addProfileSnapshot(source, profile, savedAt)
  await storage.saveFile({ kind: 'file', projectId, savedAt, project: structuredClone(project) })
  await storage.saveRecent(createRecentProject(projectId, project, savedAt))
  return project
}

export async function saveProjectReport(storage: ProjectStorage, projectId: string, source: ProjectDocument, report: ProjectReport, savedAt: string): Promise<ProjectDocument> {
  const project = updateProjectReport(source, report, savedAt)
  await storage.saveFile({ kind: 'file', projectId, savedAt, project: structuredClone(project) })
  await storage.saveRecent(createRecentProject(projectId, project, savedAt))
  return project
}

export async function saveProjectDrawingPack(storage: ProjectStorage, projectId: string, source: ProjectDocument, pack: ProjectDrawingPack, savedAt: string): Promise<ProjectDocument> {
  const project = updateProjectDrawingPack(source, pack, savedAt)
  await storage.saveFile({ kind: 'file', projectId, savedAt, project: structuredClone(project) })
  await storage.saveRecent(createRecentProject(projectId, project, savedAt))
  return project
}

