import { describe, expect, it } from 'vitest'
import { MemoryProjectStorage } from '../../src/infrastructure/storage/indexeddb-storage'
import { loadRecentProjects } from '../../src/infrastructure/storage/project-lifecycle'
import type { ProjectStorage } from '../../src/infrastructure/storage/project-storage'

describe('recent project loading', () => {
  it('loads recent entries in newest-first order after restart', async () => {
    const storage = new MemoryProjectStorage()
    await storage.saveRecent({ projectId: 'old', name: 'Old', updatedAt: '2026-12-01T00:00:00.000Z', revision: 1 })
    await storage.saveRecent({ projectId: 'new', name: 'New', updatedAt: '2026-12-09T00:00:00.000Z', revision: 2 })

    const entries = await loadRecentProjects(storage)
    expect(entries.map((entry) => entry.projectId)).toEqual(['new', 'old'])
  })

  it('retries an empty first read for an in-flight persistence commit', async () => {
    let reads = 0
    const storage = {
      listRecent: async () => {
        reads += 1
        return reads === 1 ? [] : [{ projectId: 'p1', name: 'Recovered', updatedAt: '2026-12-09T00:00:00.000Z', revision: 1 }]
      },
    } as unknown as ProjectStorage

    const entries = await loadRecentProjects(storage)
    expect(entries.map((entry) => entry.projectId)).toEqual(['p1'])
    expect(reads).toBe(2)
  })
})

