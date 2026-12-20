import { describe, expect, it } from 'vitest'
import { createEmptyProject } from '../../src/domain/project/project-commands'
import { MemoryProjectStorage } from '../../src/infrastructure/storage/indexeddb-storage'
import { saveProjectScreen } from '../../src/infrastructure/storage/project-lifecycle'

describe('project screen persistence', () => {
  it('saves a calculated screen as a new project revision and updates history', async () => {
    const storage = new MemoryProjectStorage()
    const source = createEmptyProject('Lobby wall')
    const next = await saveProjectScreen(storage, 'p1', source, {
      id: 'screen-1', name: 'Main wall', geometry: 'rectangular', widthM: 6, heightM: 3, pitchMm: 3.9, cabinetColumns: 12, cabinetRows: 6,
    }, '2026-12-09T00:00:01.000Z')

    expect(next.revision).toBe(1)
    expect(next.screens[0].name).toBe('Main wall')
    expect(next.pixelMaps['screen-1'].cabinetPixelWidth).toBe(128)
    expect(next.pixelMaps['screen-1'].cabinetPixelHeight).toBe(128)
    expect((await storage.getFile('p1'))?.project.revision).toBe(1)
    expect((await storage.listRecent())[0]).toMatchObject({ projectId: 'p1', revision: 1, name: 'Lobby wall' })
  })
})

