import { getBrowserFallbackStorage, IndexedDbProjectStorage, type ProjectStorage } from './indexeddb-storage'

type BrowserStorageEnvironment = {
  indexedDB?: IDBFactory
  localStorage?: Storage
}

const indexedDbAdapters = new WeakMap<object, Map<string, IndexedDbProjectStorage>>()

export function createBrowserProjectStorage(environment: BrowserStorageEnvironment = globalThis): ProjectStorage {
  // The IndexedDB adapter is intentionally introduced behind this seam; the memory adapter keeps
  // tests, restricted browsers, and safe-mode desktop sessions usable without blocking the UI.
  if (!environment.indexedDB || typeof environment.indexedDB.open !== 'function') return getBrowserFallbackStorage()
  const factory = environment.indexedDB as object
  let adapters = indexedDbAdapters.get(factory)
  if (!adapters) {
    adapters = new Map<string, IndexedDbProjectStorage>()
    indexedDbAdapters.set(factory, adapters)
  }
  const databaseName = 'pixelmap-studio'
  const existing = adapters.get(databaseName)
  if (existing) return existing
  const adapter = new IndexedDbProjectStorage(environment.indexedDB, databaseName, environment.localStorage)
  adapters.set(databaseName, adapter)
  return adapter
}

