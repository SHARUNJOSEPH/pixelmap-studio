import { describe, expect, it } from 'vitest'
import { MemoryProjectStorage } from '../../src/infrastructure/storage/indexeddb-storage'
import { createProject, deleteProject, loadRecentProjects, saveProjectDraft } from '../../src/infrastructure/storage/project-lifecycle'

describe('project lifecycle', () => {
  it('creates a file and recent entry as one local-first operation', async () => {
    const storage = new MemoryProjectStorage()
    const result = await createProject(storage, 'Lobby wall', 'p1', '2026-12-09T00:00:00.000Z')

    expect(result.project.metadata.name).toBe('Lobby wall')
    expect((await storage.getFile('p1'))?.project.metadata.name).toBe('Lobby wall')
    expect((await storage.listRecent())[0]).toMatchObject({ projectId: 'p1', name: 'Lobby wall', revision: 0 })
  })

  it('normalizes a blank name to a useful default', async () => {
    const storage = new MemoryProjectStorage()
    const result = await createProject(storage, '   ', 'p2', '2026-12-09T00:00:00.000Z')

    expect(result.project.metadata.name).toBe('Untitled LED project')
  })

  it('uses real creation timestamps while allowing deterministic callers', async () => {
    const storage = new MemoryProjectStorage()
    const result = await createProject(storage, 'Timestamped wall', 'p3', '2026-12-09T00:00:00.000Z')

    expect(result.project.metadata.createdAt).toBe('2026-12-09T00:00:00.000Z')
    expect(result.project.metadata.updatedAt).toBe('2026-12-09T00:00:00.000Z')
  })

  it('deletes a project file, draft, and recent entry without affecting other projects', async () => {
    const storage = new MemoryProjectStorage()
    const first = await createProject(storage, 'Keep me', 'p-keep', '2026-12-09T00:00:00.000Z')
    const doomed = await createProject(storage, 'Delete me', 'p-delete', '2026-12-09T00:00:01.000Z')
    await saveProjectDraft(storage, 'p-delete', doomed.project, '2026-12-09T00:00:02.000Z', 0)

    await deleteProject(storage, 'p-delete')

    expect(await storage.getFile('p-delete')).toBeUndefined()
    expect(await storage.getDraft('p-delete')).toBeUndefined()
    expect((await loadRecentProjects(storage)).map((entry) => entry.projectId)).toEqual([first.projectId])
    expect((await storage.getFile('p-keep'))?.project.metadata.name).toBe('Keep me')
  })
})

