import { useId, useRef, useState } from 'react'
import { filterAndSortSavedStages, parseSavedStagesJson, type SavedStageEntry, type SavedStagesSortBy } from './stage-store'

type Props = {
  items: SavedStageEntry[]
  activeId?: string | null
  statusMessage?: string
  onSaveCurrent: () => void
  onLoad: (entry: SavedStageEntry) => void
  onSaveToItem: (id: string) => void
  onRenameItem: (id: string, name: string) => void
  onDeleteItem: (id: string) => void
  onClearAll: () => void
  onImportList: (items: SavedStageEntry[]) => void
}

function summarize(entry: SavedStageEntry): string {
  if (entry.objects.length === 0) return 'Empty stage'
  const labels = entry.objects.map((obj) => obj.label).filter(Boolean)
  if (labels.length === 0) return `${entry.objects.length} screens`
  const shown = labels.slice(0, 2).join(', ')
  return labels.length > 2 ? `${shown} +${labels.length - 2}` : shown
}

export function SavedStagesGallery({ items, activeId, statusMessage: externalStatus, onSaveCurrent, onLoad, onSaveToItem, onRenameItem, onDeleteItem, onClearAll, onImportList }: Props) {
  const titleId = useId()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SavedStagesSortBy>('recent')
  const [confirmClear, setConfirmClear] = useState(false)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [localStatus, setLocalStatus] = useState<string | undefined>()
  const fileRef = useRef<HTMLInputElement>(null)

  const shown = filterAndSortSavedStages(items, query, sort)
  const countLabel = query.trim() ? `${shown.length} shown | ${items.length} total` : `${items.length} ${items.length === 1 ? 'item' : 'items'}`
  const status = localStatus ?? externalStatus

  function exportList() {
    const blob = new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'saved_stages.json'
    link.click()
    URL.revokeObjectURL(url)
  }

  function importList(file: File) {
    file.text()
      .then((raw) => { const parsed = parseSavedStagesJson(raw); onImportList(parsed); setLocalStatus(`Loaded ${parsed.length} saved stages`) })
      .catch(() => setLocalStatus('Invalid saved stages JSON file.'))
  }

  return (
    <section className="sent-screens-section saved-stages-section" aria-labelledby={titleId}>
      <div className="sent-screens-header">
        <div className="sent-screens-title-row">
          <h3 id={titleId}>Saved Stages</h3>
          <span className="sent-count-badge">{countLabel}</span>
          {status && <span className="calculation-note">{status}</span>}
        </div>
        <div className="sent-screens-controls">
          <button type="button" className="sent-btn-primary" onClick={() => { setLocalStatus(undefined); onSaveCurrent() }}>Save current stage</button>
          <label className="sent-control-field">
            <span>Search</span>
            <input aria-label="Search saved stages" type="text" placeholder="name or screen..." value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
          <label className="sent-control-field">
            <span>Sort</span>
            <select aria-label="Sort saved stages" value={sort} onChange={(event) => setSort(event.target.value as SavedStagesSortBy)}>
              <option value="recent">Most recent</option>
              <option value="name">Name</option>
              <option value="screens">Screens</option>
            </select>
          </label>
          {confirmClear ? (
            <div className="sent-inline-confirm">
              <button type="button" className="sent-btn-danger" onClick={() => { setConfirmClear(false); setLocalStatus(undefined); onClearAll() }}>Confirm clear</button>
              <button type="button" className="sent-btn-secondary" onClick={() => setConfirmClear(false)}>Cancel</button>
            </div>
          ) : (
            <button type="button" className="sent-btn-danger-outline" disabled={items.length === 0} onClick={() => setConfirmClear(true)}>Clear all</button>
          )}
          <button type="button" className="sent-btn-secondary" disabled={items.length === 0} onClick={exportList}>Save list</button>
          <button type="button" className="sent-btn-secondary" onClick={() => fileRef.current?.click()}>Load list</button>
          <input ref={fileRef} className="visually-hidden" type="file" accept="application/json,.json" aria-label="Load saved stages JSON" onChange={(event) => { const file = event.target.files?.[0]; event.currentTarget.value = ''; if (file) importList(file) }} />
        </div>
      </div>

      <div className="sent-gallery" role="list" aria-label="Saved Stages">
        {items.length === 0 ? (
          <p className="sent-gallery-empty">No stages saved yet. Arrange screens and click &quot;Save stage&quot; to store layouts.</p>
        ) : shown.length === 0 ? (
          <p className="sent-gallery-empty">No matching stages found for &quot;{query}&quot;.</p>
        ) : (
          shown.map((entry) => (
            <article
              key={entry.id}
              role="listitem"
              className={activeId === entry.id ? 'sent-item is-active' : 'sent-item'}
              title="Double-click to load this saved stage"
              onDoubleClick={() => { setLocalStatus(undefined); onLoad(entry) }}
            >
              <div className="sent-thumb" style={!entry.thumbnailUrl ? { backgroundColor: entry.environment.bgColor ?? '#101820' } : undefined}>
                {entry.thumbnailUrl
                  ? <img src={entry.thumbnailUrl} alt={entry.name} />
                  : <div className="saved-canvas-thumb-fallback" aria-hidden="true">{entry.objects.length} {entry.objects.length === 1 ? 'screen' : 'screens'}</div>}
                <div className="sent-badges">
                  <span className="badge-chip">{entry.objects.length} {entry.objects.length === 1 ? 'screen' : 'screens'}</span>
                  <span className="badge-chip">{entry.projection === 'orthographic' ? 'Ortho' : 'Persp'}</span>
                </div>
              </div>
              {renaming === entry.id ? (
                <div className="sent-rename-row">
                  <input
                    type="text"
                    aria-label={`Rename ${entry.name}`}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') { if (draft.trim()) onRenameItem(entry.id, draft.trim()); setRenaming(null) }
                      if (event.key === 'Escape') setRenaming(null)
                    }}
                    autoFocus
                  />
                  <button type="button" className="sent-btn-primary" onClick={() => { if (draft.trim()) onRenameItem(entry.id, draft.trim()); setRenaming(null) }}>OK</button>
                </div>
              ) : (
                <div className="sent-title">{entry.name}</div>
              )}
              <div className="sent-meta">{summarize(entry)}</div>
              <div className="sent-actions">
                <button type="button" className="sent-btn-primary" title="Load this saved stage" onClick={() => { setLocalStatus(undefined); onLoad(entry) }}>Load</button>
                <button type="button" className="sent-btn-save" title="Overwrite this saved stage with the current layout" onClick={() => { setLocalStatus(undefined); onSaveToItem(entry.id) }}>Save</button>
                <button type="button" className="sent-btn-secondary" onClick={() => { setRenaming(entry.id); setDraft(entry.name) }}>Rename</button>
                <button type="button" className="sent-btn-danger" aria-label={`Delete ${entry.name}`} onClick={() => { setLocalStatus(undefined); onDeleteItem(entry.id) }}>Delete</button>
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  )
}
