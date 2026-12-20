import type { ProjectDocument } from '../../domain/project/project-commands'
import type { ProjectDraftRecord, ProjectFileRecord } from './project-storage'
import type { RecentProject } from './recent-projects'

export type StorageRecord = ProjectDocument | ProjectDraftRecord | ProjectFileRecord | RecentProject

export interface ProjectStorage {
  saveDraft(record: ProjectDraftRecord): Promise<void>
  getDraft(projectId: string): Promise<ProjectDraftRecord | undefined>
  deleteDraft(projectId: string): Promise<void>
  saveFile(record: ProjectFileRecord): Promise<void>
  getFile(projectId: string): Promise<ProjectFileRecord | undefined>
  deleteFile(projectId: string): Promise<void>
  listFiles(): Promise<ProjectFileRecord[]>
  saveRecent(entry: RecentProject): Promise<void>
  deleteRecent(projectId: string): Promise<void>
  listRecent(): Promise<RecentProject[]>
}

type StoredRecord = { store: 'drafts' | 'files' | 'recent'; key: string; value: StorageRecord }

export class MemoryProjectStorage implements ProjectStorage {
  private readonly records = new Map<string, StoredRecord>()

  async saveDraft(record: ProjectDraftRecord): Promise<void> { this.records.set('draft:' + record.projectId, { store: 'drafts', key: record.projectId, value: structuredClone(record) }) }
  async getDraft(projectId: string): Promise<ProjectDraftRecord | undefined> { return this.read<ProjectDraftRecord>('draft:' + projectId) }
  async deleteDraft(projectId: string): Promise<void> { this.records.delete('draft:' + projectId) }
  async saveFile(record: ProjectFileRecord): Promise<void> { this.records.set('file:' + record.projectId, { store: 'files', key: record.projectId, value: structuredClone(record) }) }
  async getFile(projectId: string): Promise<ProjectFileRecord | undefined> { return this.read<ProjectFileRecord>('file:' + projectId) }
  async deleteFile(projectId: string): Promise<void> { this.records.delete('file:' + projectId) }
  async listFiles(): Promise<ProjectFileRecord[]> { return [...this.records.values()].filter((record): record is StoredRecord & { value: ProjectFileRecord } => record.store === 'files').map((record) => structuredClone(record.value)) }
  async saveRecent(entry: RecentProject): Promise<void> { this.records.set('recent:' + entry.projectId, { store: 'recent', key: entry.projectId, value: structuredClone(entry) }) }
  async deleteRecent(projectId: string): Promise<void> { this.records.delete('recent:' + projectId) }
  async listRecent(): Promise<RecentProject[]> {
    return [...this.records.values()].filter((record): record is StoredRecord & { value: RecentProject } => record.store === 'recent').map((record) => structuredClone(record.value))
  }
  private async read<T extends StorageRecord>(key: string): Promise<T | undefined> {
    const record = this.records.get(key)
    return record ? structuredClone(record.value as T) : undefined
  }
}

const browserFallbackStorage = new MemoryProjectStorage()

export function getBrowserFallbackStorage(): MemoryProjectStorage {
  return browserFallbackStorage
}

export class IndexedDbProjectStorage implements ProjectStorage {
  private readonly databaseName: string
  private readonly databasePromise: Promise<IDBDatabase>
  private readonly recentIndexStorage?: Storage

  constructor(indexedDB: IDBFactory, databaseName = 'pixelmap-studio', recentIndexStorage?: Storage) {
    this.databaseName = databaseName
    this.recentIndexStorage = recentIndexStorage
    const openRequest = indexedDB.open(databaseName, 1)
    this.databasePromise = new Promise((resolve, reject) => {
      openRequest.onupgradeneeded = () => {
        const database = openRequest.result
        for (const store of ['drafts', 'files', 'recent']) if (!database.objectStoreNames.contains(store)) database.createObjectStore(store)
      }
      openRequest.onsuccess = () => resolve(openRequest.result)
      openRequest.onerror = () => reject(openRequest.error ?? new Error('Unable to open project storage.'))
    })
  }

  async saveDraft(record: ProjectDraftRecord): Promise<void> { return this.write('drafts', record.projectId, record) }
  async getDraft(projectId: string): Promise<ProjectDraftRecord | undefined> { return this.read('drafts', projectId) }
  async deleteDraft(projectId: string): Promise<void> { return this.delete('drafts', projectId) }
  async saveFile(record: ProjectFileRecord): Promise<void> { return this.write('files', record.projectId, record) }
  async getFile(projectId: string): Promise<ProjectFileRecord | undefined> { return this.read('files', projectId) }
  async deleteFile(projectId: string): Promise<void> { return this.delete('files', projectId) }
  async listFiles(): Promise<ProjectFileRecord[]> { return this.list('files') }
  async saveRecent(entry: RecentProject): Promise<void> {
    await this.write('recent', entry.projectId, entry)
    const entries = await this.listRecentFromIndex()
    const next = entries.filter((existing) => existing.projectId !== entry.projectId)
    next.push(structuredClone(entry))
    try { this.recentIndexStorage?.setItem('pixelmap-studio.recent.v1', JSON.stringify(next)) } catch { /* storage is best effort */ }
  }
  async deleteRecent(projectId: string): Promise<void> {
    await this.delete('recent', projectId)
    const entries = await this.listRecentFromIndex()
    const next = entries.filter((existing) => existing.projectId !== projectId)
    try {
      if (next.length === 0) this.recentIndexStorage?.removeItem('pixelmap-studio.recent.v1')
      else this.recentIndexStorage?.setItem('pixelmap-studio.recent.v1', JSON.stringify(next))
    } catch { /* storage is best effort */ }
  }
  async listRecent(): Promise<RecentProject[]> {
    const indexed = await this.listRecentFromIndex()
    const durable = await this.list<RecentProject>('recent')
    const merged = new Map<string, RecentProject>()
    for (const entry of [...durable, ...indexed]) {
      const existing = merged.get(entry.projectId)
      if (!existing || entry.updatedAt.localeCompare(existing.updatedAt) > 0 || (entry.updatedAt === existing.updatedAt && entry.revision > existing.revision)) merged.set(entry.projectId, structuredClone(entry))
    }
    return [...merged.values()]
  }

  private async listRecentFromIndex(): Promise<RecentProject[]> {
    try {
      const raw = this.recentIndexStorage?.getItem('pixelmap-studio.recent.v1')
      if (!raw) return []
      const parsed = JSON.parse(raw) as RecentProject[]
      return Array.isArray(parsed) ? parsed : []
    } catch { return [] }
  }

  private async database(): Promise<IDBDatabase> {
    return this.databasePromise
  }

  private async write(storeName: string, key: string, value: StorageRecord): Promise<void> {
    const database = await this.database()
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(storeName, 'readwrite')
      transaction.objectStore(storeName).put(structuredClone(value), key)
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(transaction.error ?? new Error('Unable to save project storage record.'))
      transaction.onerror = () => reject(transaction.error ?? new Error('Unable to save project storage record.'))
    })
  }

  private async read<T>(storeName: string, key: string): Promise<T | undefined> {
    const database = await this.database()
    return new Promise<T | undefined>((resolve, reject) => {
      const request = database.transaction(storeName, 'readonly').objectStore(storeName).get(key)
      request.onsuccess = () => resolve(request.result as T | undefined)
      request.onerror = () => reject(request.error ?? new Error('Unable to read project storage record.'))
    })
  }

  private async delete(storeName: string, key: string): Promise<void> {
    const database = await this.database()
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(storeName, 'readwrite')
      transaction.objectStore(storeName).delete(key)
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(transaction.error ?? new Error('Unable to delete project storage record.'))
      transaction.onerror = () => reject(transaction.error ?? new Error('Unable to delete project storage record.'))
    })
  }

  private async list<T>(storeName: string): Promise<T[]> {
    const database = await this.database()
    return new Promise<T[]>((resolve, reject) => {
      const request = database.transaction(storeName, 'readonly').objectStore(storeName).getAll()
      request.onsuccess = () => resolve(request.result as T[])
      request.onerror = () => reject(request.error ?? new Error('Unable to list project storage records.'))
    })
  }
}

