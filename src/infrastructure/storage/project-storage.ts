import type { ProjectDocument } from '../../domain/project/project-commands'

export type DraftStatus = 'pending' | 'restored' | 'discarded'

export type ProjectDraftRecord = {
  kind: 'draft'
  projectId: string
  savedAt: string
  project: ProjectDocument
  baseRevision: number
  status: DraftStatus
}

export type ProjectFileRecord = {
  kind: 'file'
  projectId: string
  savedAt: string
  project: ProjectDocument
}

export function recentProjectFromFile(record: ProjectFileRecord): import('./recent-projects').RecentProject {
  return { projectId: record.projectId, name: record.project.metadata.name, updatedAt: record.savedAt, revision: record.project.revision }
}

export type RecoveryAction = 'restore-draft' | 'use-file' | 'compare' | 'none'
export type RecoveryComparison = 'draft-newer' | 'file-newer' | 'same' | 'diverged'

export function createDraftRecord(projectId: string, project: ProjectDocument, savedAt: string, baseRevision = project.revision): ProjectDraftRecord {
  return { kind: 'draft', projectId, savedAt, project: structuredClone(project), baseRevision, status: 'pending' }
}

export function compareProjectVersions(draft: ProjectDocument, file: ProjectDocument): RecoveryComparison {
  if (draft.revision === file.revision) return JSON.stringify(draft) === JSON.stringify(file) ? 'same' : 'diverged'
  return draft.revision > file.revision ? 'draft-newer' : 'file-newer'
}

export function resolveRecoveryConflict(file: ProjectFileRecord, draft: ProjectDraftRecord): { action: RecoveryAction; comparison: RecoveryComparison } {
  const comparison = compareProjectVersions(draft.project, file.project)
  if (draft.baseRevision < file.project.revision && draft.baseRevision < draft.project.revision) return { action: 'compare', comparison: 'diverged' }
  if (comparison === 'draft-newer') return { action: 'restore-draft', comparison }
  if (comparison === 'file-newer') return { action: 'use-file', comparison }
  if (comparison === 'diverged') return { action: 'compare', comparison }
  return { action: 'none', comparison }
}

