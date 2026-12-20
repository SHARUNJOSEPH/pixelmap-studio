import { describe, expect, it } from 'vitest'
import { createEmptyProject } from '../../src/domain/project/project-commands'
import { MemoryProjectStorage } from '../../src/infrastructure/storage/indexeddb-storage'
import { discardProjectDraft, getProjectRecovery, openProject, restoreProjectDraft, saveProjectDocument, saveProjectDraft } from '../../src/infrastructure/storage/project-lifecycle'

describe('project open and autosave', () => {
  it('opens the complete saved document rather than only recent metadata', async () => {
    const storage = new MemoryProjectStorage()
    const project = createEmptyProject('Saved wall')
    project.screens.push({ id: 'screen-1', name: 'Main wall', geometry: 'rectangular', widthM: 6, heightM: 3, pitchMm: 3.9, cabinetColumns: 12, cabinetRows: 6 })
    await storage.saveFile({ kind: 'file', projectId: 'p1', savedAt: '2026-12-09T00:00:00.000Z', project })

    const opened = await openProject(storage, 'p1')
    expect(opened?.metadata.name).toBe('Saved wall')
    expect(opened?.screens[0].widthM).toBe(6)
  })

  it('stores an autosave draft without changing the saved file', async () => {
    const storage = new MemoryProjectStorage()
    const file = createEmptyProject('Draft wall')
    await storage.saveFile({ kind: 'file', projectId: 'p1', savedAt: '2026-12-09T00:00:00.000Z', project: file })
    const draft = structuredClone(file)
    draft.metadata.name = 'Draft wall edited'
    draft.revision = 1

    await saveProjectDraft(storage, 'p1', draft, '2026-12-09T00:00:01.000Z', 0)
    expect((await storage.getDraft('p1'))?.project.metadata.name).toBe('Draft wall edited')
    expect((await storage.getFile('p1'))?.project.metadata.name).toBe('Draft wall')
  })

  it('keeps an explicit base revision on the draft', async () => {
    const storage = new MemoryProjectStorage()
    const project = createEmptyProject('Base revision')
    await saveProjectDraft(storage, 'p1', project, '2026-12-09T00:00:00.000Z', 7)
    expect((await storage.getDraft('p1'))?.baseRevision).toBe(7)
  })

  it('normalizes the committed timestamp for generic document saves', async () => {
    const storage = new MemoryProjectStorage()
    const project = createEmptyProject('Document save')
    project.metadata.updatedAt = '1970-01-01T00:00:00.000Z'
    const saved = await saveProjectDocument(storage, 'p2', project, '2026-12-09T00:00:03.000Z')

    expect(saved.metadata.updatedAt).toBe('2026-12-09T00:00:03.000Z')
    expect((await storage.getFile('p2'))?.project.metadata.updatedAt).toBe('2026-12-09T00:00:03.000Z')
  })

  it('detects, restores, and clears a newer draft without changing the saved file first', async () => {
    const storage = new MemoryProjectStorage()
    const file = createEmptyProject('Saved wall', '2026-12-09T00:00:00.000Z')
    await storage.saveFile({ kind: 'file', projectId: 'p3', savedAt: '2026-12-09T00:00:00.000Z', project: file })
    const draft = structuredClone(file)
    draft.metadata.name = 'Recovered wall'
    draft.revision = 1
    await saveProjectDraft(storage, 'p3', draft, '2026-12-09T00:00:01.000Z', 0)

    const recovery = await getProjectRecovery(storage, 'p3')
    expect(recovery?.action).toBe('restore-draft')
    expect((await storage.getFile('p3'))?.project.metadata.name).toBe('Saved wall')
    const restored = await restoreProjectDraft(storage, recovery!, '2026-12-09T00:00:02.000Z')
    expect(restored.metadata.name).toBe('Recovered wall')
    expect(await storage.getDraft('p3')).toBeUndefined()

    await saveProjectDraft(storage, 'p3', draft, '2026-12-09T00:00:03.000Z', 1)
    await discardProjectDraft(storage, 'p3')
    expect(await storage.getDraft('p3')).toBeUndefined()
  })
})

