import { describe, expect, it } from 'vitest'
import { IndexedDbProjectStorage, MemoryProjectStorage } from '../../src/infrastructure/storage/indexeddb-storage'
import { createBrowserProjectStorage } from '../../src/infrastructure/storage/browser-storage'

describe('browser storage selection', () => {
  it('uses the memory fallback when IndexedDB is unavailable', () => {
    const storage = createBrowserProjectStorage({ indexedDB: undefined })
    expect(storage).toBeInstanceOf(MemoryProjectStorage)
  })

  it('reuses the fallback store so local data survives adapter recreation', async () => {
    const first = createBrowserProjectStorage({ indexedDB: undefined })
    await first.saveRecent({ projectId: 'p1', name: 'Persisted', updatedAt: '2026-12-09T00:00:00.000Z', revision: 0 })
    const second = createBrowserProjectStorage({ indexedDB: undefined })
    expect((await second.listRecent())[0].name).toBe('Persisted')
  })

  it('selects IndexedDB when the browser exposes it', () => {
    const indexedDB = { open: () => ({}) } as unknown as IDBFactory
    const storage = createBrowserProjectStorage({ indexedDB })
    expect(storage).toBeInstanceOf(IndexedDbProjectStorage)
  })

  it('reuses one IndexedDB adapter per factory', () => {
    let openCalls = 0
    const indexedDB = { open: () => { openCalls += 1; return {} } } as unknown as IDBFactory
    const first = createBrowserProjectStorage({ indexedDB })
    const second = createBrowserProjectStorage({ indexedDB })
    expect(second).toBe(first)
    expect(openCalls).toBe(1)
  })

})

