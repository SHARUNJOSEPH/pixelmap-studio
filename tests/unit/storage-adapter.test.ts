import { describe, expect, it } from 'vitest'
import { createEmptyProject } from '../../src/domain/project/project-commands'
import { createDraftRecord } from '../../src/infrastructure/storage/project-storage'
import { MemoryProjectStorage } from '../../src/infrastructure/storage/indexeddb-storage'
import { createRecentProject } from '../../src/infrastructure/storage/recent-projects'

describe('local project storage adapter', () => {
  it('round-trips immutable drafts, files, and recent entries', async () => {
    const storage = new MemoryProjectStorage()
    const project = createEmptyProject('Storage test')
    const draft = createDraftRecord('p1', project, '2026-12-09T00:00:00.000Z')
    await storage.saveDraft(draft)
    project.metadata.name = 'mutated after save'

    expect((await storage.getDraft('p1'))?.project.metadata.name).toBe('Storage test')
    await storage.saveRecent(createRecentProject('p1', project))
    expect((await storage.listRecent())[0].projectId).toBe('p1')

    await storage.saveFile({ kind: 'file', projectId: 'p1', savedAt: '2026-12-09T00:00:00.000Z', project })
    await storage.deleteDraft('p1')
    await storage.deleteFile('p1')
    await storage.deleteRecent('p1')
    expect(await storage.getDraft('p1')).toBeUndefined()
    expect(await storage.getFile('p1')).toBeUndefined()
    expect(await storage.listRecent()).toEqual([])
  })
})

