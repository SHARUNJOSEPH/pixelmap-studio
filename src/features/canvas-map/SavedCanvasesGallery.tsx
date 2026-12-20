import { useId, useRef, useState } from 'react'
import {
  filterAndSortSavedCanvases,
  parseSavedCanvasesJson,
  type SavedCanvasesSortBy,
  type SavedCanvasEntry,
} from '../pixel-map/sent-screens-store'

type SavedCanvasesGalleryProps = {
  items: SavedCanvasEntry[]
  activeId?: string | null
  statusMessage?: string
  onSaveCurrent: () => void
  onLoad: (entry: SavedCanvasEntry) => void
  onSaveToItem: (id: string) => void
  onRenameItem: (id: string, nextName: string) => void
  onDeleteItem: (id: string) => void
  onClearAll: () => void
  onImportList: (items: SavedCanvasEntry[]) => void
}

function summarizeScreens(entry: SavedCanvasEntry): string {
  if (entry.objects.length === 0) return 'Empty canvas'
  const labels = entry.objects.map((obj) => obj.label).filter(Boolean)
  if (labels.length === 0) return `${entry.objects.length} ${entry.objects.length === 1 ? 'screen' : 'screens'}`
  const shown = labels.slice(0, 2).join(', ')
  return labels.length > 2 ? `${shown} +${labels.length - 2}` : shown
}

/** Gallery of saved multi-screen CanvasMap compositions with load, overwrite, rename, delete, and JSON import/export. */
export function SavedCanvasesGallery({
  items,
  activeId,
  statusMessage: externalStatus,
  onSaveCurrent,
  onLoad,
  onSaveToItem,
  onRenameItem,
  onDeleteItem,
  onClearAll,
  onImportList,
}: SavedCanvasesGalleryProps) {
  const titleId = useId()
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState<SavedCanvasesSortBy>('recent')
  const [confirmClear, setConfirmClear] = useState(false)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [localStatus, setLocalStatus] = useState<string | undefined>()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const shown = filterAndSortSavedCanvases(items, searchQuery, sortBy)
  const countLabel = searchQuery.trim()
    ? `${shown.length} shown | ${items.length} total`
    : `${items.length} ${items.length === 1 ? 'item' : 'items'}`
  const shownStatus = localStatus ?? externalStatus

  function startRename(entry: SavedCanvasEntry) {
    setRenamingId(entry.id)
    setRenameDraft(entry.name)
  }

  function commitRename(id: string) {
    const trimmed = renameDraft.trim()
    if (trimmed) onRenameItem(id, trimmed)
    setRenamingId(null)
  }

  function exportList() {
    const blob = new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'saved_canvases.json'
    link.click()
    URL.revokeObjectURL(url)
  }

  function handleImportChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    file.text().then((raw) => {
      const parsed = parseSavedCanvasesJson(raw)
      onImportList(parsed)
      setLocalStatus(`Loaded ${parsed.length} saved canvases`)
    }).catch(() => {
      setLocalStatus('Invalid saved canvases JSON file.')
    })
  }

  return (
    <section className="sent-screens-section saved-canvases-section" aria-labelledby={titleId}>
      <div className="sent-screens-header">
        <div className="sent-screens-title-row">
          <h3 id={titleId}>Saved Canvases</h3>
          <span className="sent-count-badge">{countLabel}</span>
          {shownStatus && <span className="calculation-note">{shownStatus}</span>}
        </div>
        <div className="sent-screens-controls">
          <button
            type="button"
            className="sent-btn-primary"
            onClick={() => { setLocalStatus(undefined); onSaveCurrent() }}
          >
            Save current canvas
          </button>
          <label className="sent-control-field">
            <span>Search</span>
            <input
              type="text"
              aria-label="Search saved canvases"
              placeholder="name or size..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
          </label>
          <label className="sent-control-field">
            <span>Sort</span>
            <select
              aria-label="Sort saved canvases"
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value as SavedCanvasesSortBy)}
            >
              <option value="recent">Most recent</option>
              <option value="name">Name</option>
              <option value="screens">Screens</option>
            </select>
          </label>
          {confirmClear ? (
            <div className="sent-inline-confirm">
              <button
                type="button"
                className="sent-btn-danger"
                onClick={() => { setConfirmClear(false); setLocalStatus(undefined); onClearAll() }}
              >
                Confirm clear
              </button>
              <button type="button" className="sent-btn-secondary" onClick={() => setConfirmClear(false)}>
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="sent-btn-danger-outline"
              disabled={items.length === 0}
              onClick={() => setConfirmClear(true)}
            >
              Clear all
            </button>
          )}
          <button type="button" className="sent-btn-secondary" disabled={items.length === 0} onClick={exportList}>
            Save list
          </button>
          <button type="button" className="sent-btn-secondary" onClick={() => fileInputRef.current?.click()}>
            Load list
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="visually-hidden"
            aria-label="Load saved canvases JSON"
            onChange={handleImportChange}
          />
        </div>
      </div>

      <div className="sent-gallery" role="list" aria-label="Saved Canvases">
        {items.length === 0 ? (
          <p className="sent-gallery-empty">No canvases saved yet. Arrange screens and click &quot;Save canvas&quot; to store layouts.</p>
        ) : shown.length === 0 ? (
          <p className="sent-gallery-empty">No matching canvases found for &quot;{searchQuery}&quot;.</p>
        ) : (
          shown.map((entry) => (
            <article
              key={entry.id}
              role="listitem"
              className={activeId === entry.id ? 'sent-item is-active' : 'sent-item'}
              title="Double-click to load this saved canvas"
              onDoubleClick={() => { setLocalStatus(undefined); onLoad(entry) }}
            >
              <div className="sent-thumb" style={!entry.thumbnailUrl ? { backgroundColor: entry.canvasBgColor } : undefined}>
                {entry.thumbnailUrl ? (
                  <img src={entry.thumbnailUrl} alt={entry.name} />
                ) : (
                  <div className="saved-canvas-thumb-fallback" aria-hidden="true">
                    {entry.objects.length} {entry.objects.length === 1 ? 'screen' : 'screens'}
                  </div>
                )}
                <div className="sent-badges">
                  <span className="badge-chip">{entry.logicalWidth}×{entry.logicalHeight}</span>
                  <span className="badge-chip">{entry.objects.length} {entry.objects.length === 1 ? 'screen' : 'screens'}</span>
                </div>
              </div>
              {renamingId === entry.id ? (
                <div className="sent-rename-row">
                  <input
                    type="text"
                    aria-label={`Rename ${entry.name}`}
                    value={renameDraft}
                    onChange={(event) => setRenameDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') commitRename(entry.id)
                      if (event.key === 'Escape') setRenamingId(null)
                    }}
                    autoFocus
                  />
                  <button type="button" className="sent-btn-primary" onClick={() => commitRename(entry.id)}>OK</button>
                </div>
              ) : (
                <div className="sent-title">{entry.name}</div>
              )}
              <div className="sent-meta">{summarizeScreens(entry)}</div>
              <div className="sent-actions">
                <button
                  type="button"
                  className="sent-btn-primary"
                  title="Load this saved canvas into CanvasMap"
                  onClick={() => { setLocalStatus(undefined); onLoad(entry) }}
                >
                  Load
                </button>
                <button
                  type="button"
                  className="sent-btn-save"
                  title="Overwrite this saved canvas with the current layout"
                  onClick={() => { setLocalStatus(undefined); onSaveToItem(entry.id) }}
                >
                  Save
                </button>
                <button
                  type="button"
                  className="sent-btn-secondary"
                  onClick={() => startRename(entry)}
                >
                  Rename
                </button>
                <button
                  type="button"
                  className="sent-btn-danger"
                  aria-label={`Delete ${entry.name}`}
                  onClick={() => { setLocalStatus(undefined); onDeleteItem(entry.id) }}
                >
                  Delete
                </button>
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  )
}
