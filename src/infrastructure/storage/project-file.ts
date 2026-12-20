import { migrateProject, type ProjectDocument } from '../../domain/project/project-commands'

export type ProjectFileEnvelope = { format: 'pixelmap-studio-project'; formatVersion: 1; exportedAt: string; project: ProjectDocument }

export function serializeProjectFile(project: ProjectDocument, exportedAt = new Date().toISOString()): string {
  return JSON.stringify({ format: 'pixelmap-studio-project', formatVersion: 1, exportedAt, project: structuredClone(project) }, null, 2)
}

export function parseProjectFile(input: string): ProjectDocument {
  const value = JSON.parse(input) as Partial<ProjectFileEnvelope> & { project?: unknown }
  if (value.format !== 'pixelmap-studio-project' || value.formatVersion !== 1 || value.project === undefined) throw new Error('This is not a supported PixelMap Studio project file.')
  return migrateProject(value.project)
}
