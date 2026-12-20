import type { ProjectDocument } from '../../domain/project/project-commands'

export type RecentProject = {
  projectId: string
  name: string
  updatedAt: string
  revision: number
}

export function createRecentProject(projectId: string, project: ProjectDocument, updatedAt = project.metadata.updatedAt): RecentProject {
  return { projectId, name: project.metadata.name, updatedAt, revision: project.revision }
}

export function sortRecentProjects(entries: RecentProject[]): RecentProject[] {
  return [...entries].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
}

