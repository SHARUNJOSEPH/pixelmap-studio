import { describe, expect, it } from 'vitest'
import { createEmptyProject, updateProjectPixelMap } from '../../src/domain/project/project-commands'
import { MemoryProjectStorage } from '../../src/infrastructure/storage/indexeddb-storage'
import { saveProjectPixelMap } from '../../src/infrastructure/storage/project-lifecycle'

describe('project PixelMap settings', () => {
  it('persists topology, disabled panels, and engineering limits as a revision', () => {
    const source = createEmptyProject('PixelMap project')
    const next = updateProjectPixelMap(source, 'screen-1', {
      pattern: 'serpentine-row', disabledPanels: ['1,0'], panelsPerChain: 12, dataPorts: 8, sparePorts: 1, cableStandardLengthM: 10, serviceLoopM: 0.5, powerCablePerPanelM: 0.8,
    })
    expect(next.revision).toBe(1)
    expect(next.pixelMaps['screen-1']).toEqual({
      pattern: 'serpentine-row', disabledPanels: ['1,0'], panelsPerChain: 12, dataPorts: 8, sparePorts: 1, cableStandardLengthM: 10, serviceLoopM: 0.5, powerCablePerPanelM: 0.8,
    })
  })

  it('writes PixelMap settings to the saved project and recent revision', async () => {
    const storage = new MemoryProjectStorage()
    const source = createEmptyProject('Saved PixelMap')
    const next = await saveProjectPixelMap(storage, 'p1', source, 'screen-1', { pattern: 'row-major', disabledPanels: ['1,0'], panelsPerChain: 12, dataPorts: 8, sparePorts: 1, cableStandardLengthM: 10, serviceLoopM: 0.5, powerCablePerPanelM: 0.8 }, '2026-12-09T00:00:01.000Z')
    expect(next.pixelMaps['screen-1'].disabledPanels).toEqual(['1,0'])
    expect((await storage.getFile('p1'))?.project.revision).toBe(1)
  })
})

