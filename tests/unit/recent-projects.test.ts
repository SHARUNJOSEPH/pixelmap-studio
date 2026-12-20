import { describe, expect, it } from 'vitest'
import { createEmptyProject } from '../../src/domain/project/project-commands'
import { createRecentProject, sortRecentProjects, type RecentProject } from '../../src/infrastructure/storage/recent-projects'

describe('recent project index', () => {
  it('creates a compact recent entry without embedding the project document', () => {
    const entry = createRecentProject('p1', createEmptyProject('Lobby wall', '2026-12-09T00:00:00.000Z'), '2026-12-09T00:00:00.000Z')
    expect(entry).toEqual({ projectId: 'p1', name: 'Lobby wall', updatedAt: '2026-12-09T00:00:00.000Z', revision: 0 })
    expect('project' in entry).toBe(false)
  })

  it('sorts newest projects first and leaves the source array untouched', () => {
    const entries: RecentProject[] = [
      { projectId: 'old', name: 'Old', updatedAt: '2026-12-01T00:00:00.000Z', revision: 1 },
      { projectId: 'new', name: 'New', updatedAt: '2026-12-09T00:00:00.000Z', revision: 2 },
    ]
    expect(sortRecentProjects(entries).map((entry) => entry.projectId)).toEqual(['new', 'old'])
    expect(entries[0].projectId).toBe('old')
  })
})

